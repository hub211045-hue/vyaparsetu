import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import QRCode from "qrcode";
import { getAppSecretMaterial } from "../auth-token";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const BACKUP_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const TOTP_STEP_SECONDS = 30;
const TOTP_DIGITS = 6;

function deriveEncryptionKey(): Buffer {
  return createHash("sha256")
    .update(`${getAppSecretMaterial()}:vyaparsetu-totp-aes256`)
    .digest();
}

function encodeBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

function decodeBase32(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) {
      throw new Error("Invalid Base32 TOTP secret");
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/**
 * Encrypts a Base32 TOTP secret at rest using AES-256-GCM authenticated encryption.
 */
export function encryptTotpSecret(secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

/**
 * Decrypts an AES-256-GCM encrypted Base32 TOTP secret stored on the user's profile.
 */
export function decryptTotpSecret(stored: string): string {
  const parts = stored.split(":");
  if (parts.length !== 3) {
    throw new Error("Malformed encrypted TOTP secret");
  }
  const [ivHex, tagHex, dataHex] = parts;
  const decipher = createDecipheriv(
    "aes-256-gcm",
    deriveEncryptionKey(),
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

function computeTotpAtCounter(secretBytes: Buffer, counter: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter), 0);
  const hmac = createHmac("sha1", secretBytes).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, "0");
}

/**
 * Validates a 6-digit RFC 6238 TOTP code (Google Authenticator compatible) within +/-1 time window.
 */
export function verifyTotpCode(
  base32Secret: string,
  rawCode: string,
  nowMs = Date.now(),
  window = 1
): boolean {
  const cleanCode = rawCode.replace(/[\s-]/g, "");
  if (!/^\d{6}$/.test(cleanCode)) return false;

  const secretBytes = decodeBase32(base32Secret);
  const currentCounter = Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);
  const providedBuf = Buffer.from(cleanCode, "utf8");

  let matched = false;
  for (let delta = -window; delta <= window; delta += 1) {
    const step = currentCounter + delta;
    if (step < 0) continue;
    const candidate = computeTotpAtCounter(secretBytes, step);
    const candidateBuf = Buffer.from(candidate, "utf8");
    if (
      candidateBuf.length === providedBuf.length &&
      timingSafeEqual(candidateBuf, providedBuf)
    ) {
      matched = true;
    }
  }
  return matched;
}

/**
 * Generates a fresh 160-bit Base32 TOTP secret, otpauth URI, and scannable QR code data URL.
 */
export async function createTotpEnrollment(email: string) {
  const secret = encodeBase32(randomBytes(20));
  const accountLabel = encodeURIComponent(`VyaparSetu:${email}`);
  const otpauthUri = `otpauth://totp/${accountLabel}?secret=${secret}&issuer=VyaparSetu&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_STEP_SECONDS}`;
  const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
    width: 220,
    margin: 1,
    color: { dark: "#1d1d1f", light: "#ffffff" },
  });

  return {
    secret,
    encryptedSecret: encryptTotpSecret(secret),
    otpauthUri,
    qrDataUrl,
  };
}

function hashBackupCode(normalizedCode: string): string {
  return createHmac("sha256", `${getAppSecretMaterial()}:vyaparsetu-backup`)
    .update(normalizedCode)
    .digest("hex");
}

function normalizeBackupInput(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/**
 * Creates 8 single-use recovery backup codes and returns both plaintext display codes and HMAC hashes.
 */
export function generateBackupCodes(count = 8): {
  plainCodes: string[];
  hashes: string[];
} {
  const plainCodes: string[] = [];
  const hashes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const bytes = randomBytes(8);
    const raw = Array.from(bytes, (b) => BACKUP_ALPHABET[b % BACKUP_ALPHABET.length]).join("");
    plainCodes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
    hashes.push(hashBackupCode(raw));
  }
  return { plainCodes, hashes };
}

/**
 * Verifies a single-use backup code in constant time and removes it from remaining stored hashes.
 */
export function consumeBackupCode(
  storedHashes: string[],
  rawInput: string
): { matched: boolean; remainingHashes: string[] } {
  const normalized = normalizeBackupInput(rawInput);
  if (normalized.length < 6) {
    return { matched: false, remainingHashes: storedHashes };
  }

  const expectedBuf = Buffer.from(hashBackupCode(normalized), "hex");
  let matchIndex = -1;

  for (let i = 0; i < storedHashes.length; i += 1) {
    const candidateBuf = Buffer.from(storedHashes[i], "hex");
    if (
      candidateBuf.length === expectedBuf.length &&
      timingSafeEqual(candidateBuf, expectedBuf)
    ) {
      matchIndex = i;
    }
  }

  if (matchIndex === -1) {
    return { matched: false, remainingHashes: storedHashes };
  }

  const remainingHashes = storedHashes.filter((_, idx) => idx !== matchIndex);
  return { matched: true, remainingHashes };
}
