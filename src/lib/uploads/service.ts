import "server-only";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp, { type OutputInfo } from "sharp";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { randomToken, sha256 } from "@/lib/security/hash";
import { HttpError } from "@/lib/security/request";

export const ALLOWED_MIME = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;
type Mime = (typeof ALLOWED_MIME)[number];

const MAX_DIMENSION = 2048; // images are downscaled to fit inside 2048×2048
const MAX_INPUT_PIXELS = 50_000_000;
const USER_QUOTA_BYTES = 500 * 1024 * 1024;

/** Identify the real file type from its magic bytes (never trust the browser's MIME type). */
export function sniffImage(buf: Buffer): Mime | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf.subarray(1, 4).toString("ascii") === "PNG") return "image/png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  if (buf.subarray(0, 6).toString("ascii") === "GIF87a" || buf.subarray(0, 6).toString("ascii") === "GIF89a") return "image/gif";
  return null;
}

/** Images go to disk when UPLOAD_DIR is set, otherwise into the database. */
function useDisk() {
  return env.uploadDir !== "";
}

function root() {
  return path.resolve(env.uploadDir);
}

function safePath(storageKey: string) {
  const full = path.resolve(root(), storageKey);
  if (!full.startsWith(root() + path.sep)) throw new HttpError(400, "bad_path", "Invalid file path");
  return full;
}

/**
 * Validate an uploaded image, re-encode it (which strips EXIF/GPS metadata
 * and neutralises polyglot files), store it outside the web root and record it.
 */
export async function storeImage(userId: string, file: File) {
  if (file.size === 0) throw new HttpError(400, "empty_file", "The file is empty");
  if (file.size > env.maxUploadBytes) {
    throw new HttpError(413, "file_too_large", `Images must be smaller than ${Math.round(env.maxUploadBytes / 1024 / 1024)} MB`);
  }
  const input = Buffer.from(await file.arrayBuffer());
  const sniffed = sniffImage(input);
  if (!sniffed) throw new HttpError(415, "unsupported_type", "Only PNG, JPEG, WebP and GIF images are supported");

  const used = await prisma.uploadedFile.aggregate({ where: { userId }, _sum: { sizeBytes: true } });
  if ((used._sum.sizeBytes ?? 0) + input.length > USER_QUOTA_BYTES) throw new HttpError(413, "quota_exceeded", "Upload storage quota reached");

  let out: { data: Buffer; info: OutputInfo };
  let mime: Mime;
  try {
    let img = sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, animated: false, failOn: "error" })
      .rotate()
      .resize({ width: MAX_DIMENSION, height: MAX_DIMENSION, fit: "inside", withoutEnlargement: true });
    if (sniffed === "image/jpeg") { img = img.jpeg({ quality: 86, mozjpeg: true }); mime = "image/jpeg"; }
    else if (sniffed === "image/webp") { img = img.webp({ quality: 86 }); mime = "image/webp"; }
    else { img = img.png({ compressionLevel: 8 }); mime = "image/png"; } // PNG and GIF (first frame) → PNG
    out = await img.toBuffer({ resolveWithObject: true });
  } catch {
    throw new HttpError(415, "invalid_image", "The image could not be read. It may be corrupted.");
  }

  const ext = mime === "image/jpeg" ? "jpg" : mime === "image/webp" ? "webp" : "png";
  const storageKey = `${userId}/${randomToken(18)}.${ext}`;
  if (useDisk()) {
    const full = safePath(storageKey);
    await mkdir(path.dirname(full), { recursive: true, mode: 0o700 });
    await writeFile(full, out.data, { mode: 0o600 });
  }

  const originalName = (file.name || "image").replace(/[^\w.\- ()]/g, "_").slice(0, 200);
  return prisma.uploadedFile.create({
    data: {
      userId,
      storageKey,
      originalName,
      mimeType: mime,
      sizeBytes: out.data.length,
      width: out.info.width,
      height: out.info.height,
      sha256: sha256(out.data),
      ...(useDisk() ? {} : { blob: { create: { data: new Uint8Array(out.data) } } }),
    },
    select: { id: true, originalName: true, mimeType: true, sizeBytes: true, width: true, height: true },
  });
}

/** Load a file, enforcing ownership. */
export async function loadImage(userId: string, fileId: string) {
  const found = await prisma.uploadedFile.findFirst({ where: { id: fileId, userId }, include: { blob: true } });
  if (!found) throw new HttpError(404, "not_found", "File not found");
  const { blob, ...row } = found;
  if (blob) return { row, data: Buffer.from(blob.data) };
  if (!useDisk()) throw new HttpError(404, "not_found", "File not found");
  const data = await readFile(safePath(row.storageKey)).catch(() => {
    throw new HttpError(404, "not_found", "File not found");
  });
  return { row, data };
}

export async function deleteImage(userId: string, fileId: string) {
  const row = await prisma.uploadedFile.findFirst({ where: { id: fileId, userId, messageId: null } });
  if (!row) throw new HttpError(404, "not_found", "File not found");
  await prisma.uploadedFile.delete({ where: { id: row.id } });
  if (useDisk()) await unlink(safePath(row.storageKey)).catch(() => {});
}

/** Remove files that were uploaded but never attached to a message (older than a day). */
export async function pruneOrphanUploads() {
  const old = await prisma.uploadedFile.findMany({ where: { messageId: null, createdAt: { lt: new Date(Date.now() - 86_400_000) } }, take: 200 });
  for (const f of old) {
    await prisma.uploadedFile.delete({ where: { id: f.id } });
    if (useDisk()) await unlink(safePath(f.storageKey)).catch(() => {});
  }
  return old.length;
}
