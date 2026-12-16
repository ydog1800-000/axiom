import { describe, expect, it } from "vitest";
import { formatAccessCode, generateAccessCode, hashSecret, normalizeCode, verifySecret } from "@/lib/security/hash";
import { sniffImage } from "@/lib/uploads/service";

describe("credential hashing", () => {
  it("hashes with a random salt and verifies", async () => {
    const a = await hashSecret("12345678");
    const b = await hashSecret("12345678");
    expect(a).not.toBe(b);
    expect(a.startsWith("scrypt$")).toBe(true);
    expect(a).not.toContain("12345678");
    expect(await verifySecret("12345678", a)).toBe(true);
    expect(await verifySecret("12345679", a)).toBe(false);
    expect(await verifySecret("12345678", "garbage")).toBe(false);
  });
  it("generates 12-digit codes and formats them", () => {
    const c = generateAccessCode();
    expect(c).toMatch(/^\d{12}$/);
    expect(formatAccessCode("482109375512")).toBe("4821-0937-5512");
    expect(normalizeCode("4821-0937 5512")).toBe("482109375512");
  });
});

describe("image sniffing", () => {
  it("detects real image types from magic bytes only", () => {
    expect(sniffImage(Buffer.from("89504e470d0a1a0a0000000d49484452", "hex"))).toBe("image/png");
    expect(sniffImage(Buffer.from("ffd8ffe000104a4649460001", "hex"))).toBe("image/jpeg");
    expect(sniffImage(Buffer.from("<html><script>alert(1)</script>"))).toBeNull();
    expect(sniffImage(Buffer.from("GIF89a\0\0\0\0\0\0"))).toBe("image/gif");
  });
});
