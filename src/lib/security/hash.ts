import { createHash, createHmac, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, keylen: number, opts: object) => Promise<Buffer>;

// scrypt parameters: N=2^15, r=8, p=1 → ~32 MiB, ~50–100 ms per hash.
const N = 1 << 15;
const R = 8;
const P = 1;
const KEYLEN = 32;
const MAXMEM = 64 * 1024 * 1024;

/** Hash a secret with a random salt. Format: scrypt$N$r$p$salt$hash (base64url). */
export async function hashSecret(secret: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(secret, salt, KEYLEN, { N, r: R, p: P, maxmem: MAXMEM });
  return ["scrypt", N, R, P, salt.toString("base64url"), key.toString("base64url")].join("$");
}

export async function verifySecret(secret: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, saltB64, hashB64] = parts;
  const expected = Buffer.from(hashB64, "base64url");
  const key = await scrypt(secret, Buffer.from(saltB64, "base64url"), expected.length, {
    N: Number(n), r: Number(r), p: Number(p), maxmem: MAXMEM,
  });
  return key.length === expected.length && timingSafeEqual(key, expected);
}

/** A precomputed hash used to spend equal time when no candidate credential exists. */
let dummyHash: Promise<string> | null = null;
export function getDummyHash() {
  dummyHash ??= hashSecret(randomBytes(16).toString("hex"));
  return dummyHash;
}

/** Deterministic keyed hash for indexed lookup of high-entropy secrets. */
export function hmacLookup(value: string, pepper: string): string {
  return createHmac("sha256", pepper).update(value).digest("hex");
}

export function sha256(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Access codes are 12 random digits (~40 bits) entered on the keypad, e.g. 4821-0937-5512. */
export const ACCESS_CODE_LENGTH = 12;

export function generateAccessCode(): string {
  let out = "";
  for (let i = 0; i < ACCESS_CODE_LENGTH; i++) out += randomInt(0, 10).toString();
  return out;
}

export function normalizeCode(input: string): string {
  return input.replace(/[\s-]/g, "");
}

export function formatAccessCode(code: string): string {
  return code.replace(/(\d{4})(?=\d)/g, "$1-");
}
