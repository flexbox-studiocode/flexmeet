import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  randomInt,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";

const KEY_INFO = "flexmeet/secret-encryption/v1";

let cachedKey: { secret: string; key: Buffer } | undefined;

function encryptionKey(): Buffer {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET is required for secret storage.");
  }
  // Retain just the current derived key. Do not run scrypt per credential
  // on every admin dashboard refresh, and invalidate on secret rotation.
  if (cachedKey?.secret !== secret) {
    cachedKey = { secret, key: scryptSync(secret, KEY_INFO, 32) };
  }
  return cachedKey.key;
}

export function newId(): string {
  return randomUUID();
}

/** High-entropy URL-safe token (default 256 bits). */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Cryptographically secure numeric token, e.g. the 8-digit backup token. */
export function randomNumericToken(length = 8): string {
  let out = "";
  for (let i = 0; i < length; i += 1) out += randomInt(0, 10).toString();
  return out;
}

/**
 * Keyed hash used for QR/token verification. HMAC (not bare SHA) so a leaked
 * low-entropy backup token cannot be brute-forced offline without the key.
 */
export function hashSecret(value: string): string {
  const secret = process.env.BETTER_AUTH_SECRET || "flexmeet-dev-hash-key";
  return createHmac("sha256", secret).update(value).digest("hex");
}

export function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

/** AES-256-GCM encrypt for re-displayable server-only secrets. */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${ct.toString("base64")}`;
}

export function decryptSecret(payload: string): string {
  const [version, ivB64, tagB64, ctB64] = payload.split(":");
  if (version !== "v1" || !ivB64 || !tagB64 || !ctB64) {
    throw new Error("Unsupported secret payload.");
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    encryptionKey(),
    Buffer.from(ivB64, "base64")
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(ctB64, "base64")),
    decipher.final(),
  ]).toString("utf8");
}
