import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import type { OtpChannel, OtpPurpose } from "@prisma/client";
import { getAppSecretMaterial } from "../auth-token";
import { prisma } from "../db";
import {
  getDeliveryCapabilities,
  normalizePhoneNumber,
  sendEmailOtp,
  sendSmsOtp,
} from "./messaging.service";

const OTP_TTL_MINUTES = 5;
const OTP_COOLDOWN_SECONDS = 60;
const OTP_WINDOW_MINUTES = 15;
const OTP_MAX_PER_WINDOW = 5;

const PURPOSE_LABELS: Record<OtpPurpose, string> = {
  LOGIN_2FA: "Sign-In Verification",
  EMAIL_VERIFY: "Email Verification",
  PHONE_VERIFY: "Mobile Number Verification",
  PASSWORD_RESET: "Password Reset",
};

export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  if (!domain) return "***";
  const prefix = user.slice(0, 2);
  return `${prefix}***@${domain}`;
}

export function maskPhone(phone: string): string {
  const clean = phone.trim();
  if (clean.length <= 4) return "****";
  return `${clean.slice(0, 3)}******${clean.slice(-4)}`;
}

function hashOtpCode(code: string, profileId: string, purpose: OtpPurpose): string {
  return createHmac("sha256", `${getAppSecretMaterial()}:vyaparsetu-otp`)
    .update(`${profileId}:${purpose}:${code}`)
    .digest("hex");
}

/**
 * Generates a 6-digit CSPRNG OTP, persists its salted HMAC hash, and delivers it via real Email or SMS gateway.
 */
export async function issueAndSendOtp(params: {
  profileId: string;
  channel: OtpChannel;
  purpose: OtpPurpose;
  destination: string;
  fullName: string;
}): Promise<
  | { ok: true; maskedDestination: string; provider: string; expiresInSeconds: number }
  | { ok: false; status: number; error: string }
> {
  const caps = getDeliveryCapabilities();
  if (params.channel === "EMAIL" && !caps.emailOtp) {
    return {
      ok: false,
      status: 503,
      error:
        "Email OTP service is not configured yet. Configure RESEND_API_KEY, BREVO_API_KEY, or GMAIL_USER + GMAIL_APP_PASSWORD first.",
    };
  }
  if (params.channel === "SMS" && !caps.smsOtp) {
    return {
      ok: false,
      status: 503,
      error:
        "Mobile SMS OTP gateway is not configured yet. Configure MSG91, Twilio, or Fast2SMS API keys first, or use Google Authenticator (TOTP).",
    };
  }

  let normalizedDest = params.destination.trim();
  if (params.channel === "EMAIL") {
    normalizedDest = normalizedDest.toLowerCase();
  } else {
    const normalizedPhone = normalizePhoneNumber(normalizedDest);
    if (!normalizedPhone) {
      return { ok: false, status: 400, error: "Enter a valid mobile number (e.g. +91XXXXXXXXXX or 10 digits)" };
    }
    normalizedDest = normalizedPhone;
  }

  const now = new Date();
  const cooldownBoundary = new Date(now.getTime() - OTP_COOLDOWN_SECONDS * 1000);
  const windowBoundary = new Date(now.getTime() - OTP_WINDOW_MINUTES * 60 * 1000);

  const [latestOtp, windowCount] = await Promise.all([
    prisma.otpVerification.findFirst({
      where: {
        profileId: params.profileId,
        channel: params.channel,
        purpose: params.purpose,
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.otpVerification.count({
      where: {
        profileId: params.profileId,
        channel: params.channel,
        purpose: params.purpose,
        createdAt: { gt: windowBoundary },
      },
    }),
  ]);

  if (latestOtp && latestOtp.createdAt > cooldownBoundary) {
    const waitSec = Math.max(
      1,
      Math.ceil((latestOtp.createdAt.getTime() + OTP_COOLDOWN_SECONDS * 1000 - now.getTime()) / 1000)
    );
    return {
      ok: false,
      status: 429,
      error: `Please wait ${waitSec}s before requesting another OTP`,
    };
  }

  if (windowCount >= OTP_MAX_PER_WINDOW) {
    return {
      ok: false,
      status: 429,
      error: "Too many OTP requests. Please try again after 15 minutes.",
    };
  }

  const code = String(randomInt(100000, 1000000));
  const codeHash = hashOtpCode(code, params.profileId, params.purpose);
  const expiresAt = new Date(now.getTime() + OTP_TTL_MINUTES * 60 * 1000);

  const record = await prisma.$transaction(async (tx) => {
    await tx.otpVerification.updateMany({
      where: {
        profileId: params.profileId,
        channel: params.channel,
        purpose: params.purpose,
        consumedAt: null,
      },
      data: { consumedAt: now },
    });

    return tx.otpVerification.create({
      data: {
        profileId: params.profileId,
        channel: params.channel,
        purpose: params.purpose,
        destination: normalizedDest,
        codeHash,
        expiresAt,
      },
    });
  });

  const purposeLabel = PURPOSE_LABELS[params.purpose];
  const delivery =
    params.channel === "EMAIL"
      ? await sendEmailOtp({
          to: normalizedDest,
          fullName: params.fullName,
          code,
          purposeLabel,
          expiresMinutes: OTP_TTL_MINUTES,
        })
      : await sendSmsOtp({
          toPhone: normalizedDest,
          code,
          purposeLabel,
          expiresMinutes: OTP_TTL_MINUTES,
        });

  if (!delivery.sent) {
    await prisma.otpVerification
      .update({
        where: { id: record.id },
        data: { consumedAt: new Date() },
      })
      .catch(() => {});

    return {
      ok: false,
      status: delivery.configured ? 502 : 503,
      error: delivery.error || "Unable to send verification OTP",
    };
  }

  return {
    ok: true,
    maskedDestination:
      params.channel === "EMAIL" ? maskEmail(normalizedDest) : maskPhone(normalizedDest),
    provider: delivery.provider || params.channel,
    expiresInSeconds: OTP_TTL_MINUTES * 60,
  };
}

/**
 * Verifies and atomically consumes a 6-digit OTP code with brute-force attempt locking.
 */
export async function verifyAndConsumeOtp(params: {
  profileId: string;
  channel: OtpChannel;
  purpose: OtpPurpose;
  code: string;
}): Promise<{ ok: true; destination: string } | { ok: false; error: string }> {
  const cleanCode = params.code.replace(/[\s-]/g, "");
  if (!/^\d{6}$/.test(cleanCode)) {
    return { ok: false, error: "Enter a valid 6-digit verification code" };
  }

  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const active = await tx.otpVerification.findFirst({
      where: {
        profileId: params.profileId,
        channel: params.channel,
        purpose: params.purpose,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: "desc" },
    });

    if (!active || active.attempts >= active.maxAttempts) {
      return { ok: false, error: "Verification code expired or unavailable. Request a new code." };
    }

    const bumped = await tx.otpVerification.updateMany({
      where: {
        id: active.id,
        consumedAt: null,
        attempts: { lt: active.maxAttempts },
      },
      data: { attempts: { increment: 1 } },
    });
    if (bumped.count === 0) {
      return { ok: false, error: "Verification code is no longer valid" };
    }

    const expectedBuf = Buffer.from(active.codeHash, "hex");
    const actualBuf = Buffer.from(
      hashOtpCode(cleanCode, params.profileId, params.purpose),
      "hex"
    );

    const isMatch =
      expectedBuf.length === actualBuf.length && timingSafeEqual(expectedBuf, actualBuf);

    if (!isMatch) {
      if (active.attempts + 1 >= active.maxAttempts) {
        await tx.otpVerification.updateMany({
          where: { id: active.id, consumedAt: null },
          data: { consumedAt: now },
        });
        return {
          ok: false,
          error: "Too many incorrect attempts. Please request a fresh verification code.",
        };
      }
      return { ok: false, error: "Invalid verification code" };
    }

    const consumed = await tx.otpVerification.updateMany({
      where: { id: active.id, consumedAt: null },
      data: { consumedAt: now },
    });
    if (consumed.count === 0) {
      return { ok: false, error: "Verification code has already been used" };
    }

    return { ok: true, destination: active.destination };
  });
}
