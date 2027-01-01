import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import { getAppSecretMaterial } from "../auth-token";

function deriveDeliveryOtpKey(): Buffer {
  return createHash("sha256")
    .update(`${getAppSecretMaterial()}:vyaparsetu-delivery-otp-v1`)
    .digest();
}

export function hashDeliveryOtp(orderId: string, otp: string): string {
  return createHash("sha256")
    .update(`${getAppSecretMaterial()}:${orderId}:${otp.trim()}`)
    .digest("hex");
}

export function generateEncryptedDeliveryOtp(orderId: string): {
  otp: string;
  otpHash: string;
  otpEnc: string;
} {
  const otp = String(randomInt(1000, 10000));
  const otpHash = hashDeliveryOtp(orderId, otp);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveDeliveryOtpKey(), iv);
  const encrypted = Buffer.concat([cipher.update(otp, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  const otpEnc = `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
  return { otp, otpHash, otpEnc };
}

export function decryptDeliveryOtp(otpEnc?: string | null): string | null {
  if (!otpEnc) return null;
  try {
    const parts = otpEnc.split(":");
    if (parts.length !== 3) return null;
    const [ivHex, tagHex, dataHex] = parts;
    const decipher = createDecipheriv(
      "aes-256-gcm",
      deriveDeliveryOtpKey(),
      Buffer.from(ivHex, "hex")
    );
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, "hex")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

export function verifyDeliveryOtp(
  orderId: string,
  expectedHash: string,
  candidateOtp: string
): boolean {
  const clean = candidateOtp.trim();
  if (!/^\d{4,6}$/.test(clean)) return false;
  const candidateHash = hashDeliveryOtp(orderId, clean);
  const a = Buffer.from(expectedHash, "hex");
  const b = Buffer.from(candidateHash, "hex");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
