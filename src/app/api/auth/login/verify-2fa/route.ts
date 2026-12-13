import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, parseJsonBody } from "@/lib/api-response";
import {
  createAuthenticatedLoginResponse,
  verifyMfaChallengeToken,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyAndConsumeOtp } from "@/lib/services/otp.service";
import {
  consumeBackupCode,
  decryptTotpSecret,
  verifyTotpCode,
} from "@/lib/services/totp.service";

const verify2faSchema = z.object({
  challengeToken: z.string().trim().min(10, "Challenge token is required"),
  method: z.enum(["TOTP", "BACKUP_CODE", "EMAIL", "SMS"]),
  code: z.string().trim().min(6, "Verification code is required").max(20),
});

export async function POST(req: NextRequest) {
  const limited = checkRateLimit(req, {
    key: "auth-verify-2fa",
    limit: 15,
    windowMs: 15 * 60 * 1000,
  });
  if (!limited.allowed) return limited.response;

  try {
    const parsed = await parseJsonBody(req, verify2faSchema);
    if (!parsed.ok) return parsed.response;

    const { challengeToken, method, code } = parsed.data;
    const challenge = await verifyMfaChallengeToken(challengeToken);
    if (!challenge) {
      return apiError("2FA session expired. Please enter your email and password again.", 401);
    }

    const profile = await prisma.profile.findUnique({
      where: { id: challenge.sub },
      include: { business: true },
    });

    if (!profile || profile.status !== "ACTIVE") {
      return apiError("Account is unavailable", 403);
    }

    if (method === "TOTP") {
      if (!profile.totpEnabled || !profile.totpSecretEnc) {
        return apiError("Google Authenticator is not enabled on this account", 400);
      }
      const secret = decryptTotpSecret(profile.totpSecretEnc);
      if (!verifyTotpCode(secret, code)) {
        return apiError("Invalid Google Authenticator code", 401);
      }
    } else if (method === "BACKUP_CODE") {
      if (!profile.totpEnabled || profile.totpBackupHashes.length === 0) {
        return apiError("No backup recovery codes remaining", 400);
      }
      const result = consumeBackupCode(profile.totpBackupHashes, code);
      if (!result.matched) {
        return apiError("Invalid or already used backup recovery code", 401);
      }
      await prisma.profile.update({
        where: { id: profile.id },
        data: { totpBackupHashes: result.remainingHashes },
      });
    } else if (method === "EMAIL") {
      if (!profile.emailVerifiedAt) {
        return apiError("Email OTP 2FA requires a verified email address", 403);
      }
      const check = await verifyAndConsumeOtp({
        profileId: profile.id,
        channel: "EMAIL",
        purpose: "LOGIN_2FA",
        code,
      });
      if (!check.ok) return apiError(check.error, 401);
    } else {
      if (!profile.phoneVerifiedAt) {
        return apiError("SMS OTP 2FA requires a verified mobile number", 403);
      }
      const check = await verifyAndConsumeOtp({
        profileId: profile.id,
        channel: "SMS",
        purpose: "LOGIN_2FA",
        code,
      });
      if (!check.ok) return apiError(check.error, 401);
    }

    return createAuthenticatedLoginResponse(req, profile, profile.business);
  } catch (error) {
    console.error("Verify 2FA error:", error);
    return apiError("Unable to verify two-factor authentication", 500);
  }
}
