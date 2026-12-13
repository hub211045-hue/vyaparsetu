import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, parseJsonBody } from "@/lib/api-response";
import { getAuthenticatedContext, verifyMfaChallengeToken } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  getDeliveryCapabilities,
  normalizePhoneNumber,
} from "@/lib/services/messaging.service";
import { issueAndSendOtp } from "@/lib/services/otp.service";

const sendOtpSchema = z.object({
  channel: z.enum(["EMAIL", "SMS"]),
  purpose: z.enum(["EMAIL_VERIFY", "PHONE_VERIFY", "LOGIN_2FA", "PASSWORD_RESET"]),
  challengeToken: z.string().trim().min(10).optional(),
  phone: z.string().trim().min(8).max(20).optional(),
  identifier: z.string().trim().min(3).max(160).optional(),
});

export async function POST(req: NextRequest) {
  const limited = checkRateLimit(req, {
    key: "auth-otp-send",
    limit: 12,
    windowMs: 15 * 60 * 1000,
  });
  if (!limited.allowed) return limited.response;

  try {
    const parsed = await parseJsonBody(req, sendOtpSchema);
    if (!parsed.ok) return parsed.response;

    const { channel, purpose, challengeToken, phone, identifier } = parsed.data;
    const caps = getDeliveryCapabilities();

    if (channel === "EMAIL" && !caps.emailOtp) {
      return apiError(
        "Email OTP service is not configured yet. Set RESEND_API_KEY, BREVO_API_KEY, or GMAIL_USER + GMAIL_APP_PASSWORD first.",
        503
      );
    }
    if (channel === "SMS" && !caps.smsOtp) {
      return apiError(
        "Mobile SMS OTP gateway is not configured yet. Set MSG91, Twilio, or Fast2SMS API keys first, or use Google Authenticator (TOTP).",
        503
      );
    }

    // Mode 1: Authenticated user verifying Email or Mobile Number from Settings
    if (purpose === "EMAIL_VERIFY" || purpose === "PHONE_VERIFY") {
      const ctx = await getAuthenticatedContext();
      if (!ctx) return apiError("Authentication required", 401);

      if (purpose === "EMAIL_VERIFY" && channel !== "EMAIL") {
        return apiError("Email verification requires EMAIL channel", 400);
      }
      if (purpose === "PHONE_VERIFY" && channel !== "SMS") {
        return apiError("Mobile verification requires SMS channel", 400);
      }

      const target =
        channel === "EMAIL" ? ctx.profile.email : phone || ctx.profile.phone;
      const result = await issueAndSendOtp({
        profileId: ctx.profile.id,
        channel,
        purpose,
        destination: target,
        fullName: ctx.profile.fullName,
      });
      if (!result.ok) return apiError(result.error, result.status);

      return apiOk({
        ...result,
        message: `Verification code sent via ${result.provider} to ${result.maskedDestination}`,
      });
    }

    // Mode 2: 2FA fallback during Sign-In challenge
    if (purpose === "LOGIN_2FA") {
      if (!challengeToken) {
        return apiError("2FA challenge token is required", 400);
      }
      const challenge = await verifyMfaChallengeToken(challengeToken);
      if (!challenge) {
        return apiError("Sign-in verification session expired. Please sign in again.", 401);
      }

      const profile = await prisma.profile.findUnique({
        where: { id: challenge.sub },
      });
      if (!profile || profile.status !== "ACTIVE") {
        return apiError("Account unavailable", 403);
      }
      if (channel === "EMAIL" && !profile.emailVerifiedAt) {
        return apiError("Verify your email address in Settings before using Email OTP for 2FA", 403);
      }
      if (channel === "SMS" && !profile.phoneVerifiedAt) {
        return apiError("Verify your mobile number in Settings before using SMS OTP for 2FA", 403);
      }

      const target = channel === "EMAIL" ? profile.email : profile.phone;
      const result = await issueAndSendOtp({
        profileId: profile.id,
        channel,
        purpose: "LOGIN_2FA",
        destination: target,
        fullName: profile.fullName,
      });
      if (!result.ok) return apiError(result.error, result.status);

      return apiOk({
        ...result,
        message: `2FA OTP sent to ${result.maskedDestination}`,
      });
    }

    // Mode 3: Password Reset OTP via Email or Verified Mobile Number
    if (!identifier) {
      return apiError(
        channel === "EMAIL" ? "Registered email is required" : "Verified mobile number is required",
        400
      );
    }

    let targetProfile = null;
    if (channel === "EMAIL") {
      targetProfile = await prisma.profile.findUnique({
        where: { email: identifier.toLowerCase() },
      });
    } else {
      const normalized = normalizePhoneNumber(identifier);
      if (!normalized) {
        return apiError("Enter a valid mobile number (e.g. +91XXXXXXXXXX or 10 digits)", 400);
      }
      const matches = await prisma.profile.findMany({
        where: {
          phoneVerifiedAt: { not: null },
          phone: { in: [normalized, normalized.replace(/^\+91/, ""), normalized.replace(/^\+/, "")] },
        },
        take: 2,
      });
      if (matches.length === 1) {
        targetProfile = matches[0];
      }
    }

    if (targetProfile && targetProfile.status === "ACTIVE") {
      const result = await issueAndSendOtp({
        profileId: targetProfile.id,
        channel,
        purpose: "PASSWORD_RESET",
        destination: channel === "EMAIL" ? targetProfile.email : targetProfile.phone,
        fullName: targetProfile.fullName,
      });
      if (!result.ok && result.status >= 500) {
        return apiError(result.error, result.status);
      }
    }

    return apiOk({
      ok: true,
      message:
        channel === "EMAIL"
          ? "If an account exists for that email, a 6-digit reset OTP has been sent."
          : "If a verified account matches that mobile number, a 6-digit reset OTP has been sent.",
    });
  } catch (error) {
    console.error("Send OTP error:", error);
    return apiError("Unable to process OTP request", 500);
  }
}
