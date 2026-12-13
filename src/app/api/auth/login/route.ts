import { NextRequest } from "next/server";
import { apiError, apiOk, parseJsonBody } from "@/lib/api-response";
import {
  createAuthenticatedLoginResponse,
  signMfaChallengeToken,
  verifyPassword,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import { getDeliveryCapabilities } from "@/lib/services/messaging.service";
import { maskEmail, maskPhone } from "@/lib/services/otp.service";
import { loginSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  const ipLimited = checkRateLimit(req, {
    key: "auth-login-ip",
    limit: 25,
    windowMs: 15 * 60 * 1000,
  });
  if (!ipLimited.allowed) return ipLimited.response;

  try {
    const parsed = await parseJsonBody(req, loginSchema);
    if (!parsed.ok) return parsed.response;

    const { email, password } = parsed.data;
    const accountLimited = checkRateLimit(req, {
      key: "auth-login-account",
      identifier: email,
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (!accountLimited.allowed) return accountLimited.response;

    const profile = await prisma.profile.findUnique({
      where: { email },
      include: { business: true },
    });

    if (!profile || !(await verifyPassword(password, profile.passwordHash))) {
      return apiError("Invalid email or password", 401);
    }

    if (profile.status !== "ACTIVE") {
      return apiError(
        `Account is currently ${profile.status.toLowerCase()}. Contact platform admin.`,
        403
      );
    }

    if (profile.totpEnabled && profile.totpSecretEnc) {
      const challengeToken = await signMfaChallengeToken(profile.id);
      const caps = getDeliveryCapabilities();
      const availableMethods: Array<"TOTP" | "BACKUP_CODE" | "EMAIL" | "SMS"> = [
        "TOTP",
        "BACKUP_CODE",
      ];
      if (caps.emailOtp && profile.emailVerifiedAt) {
        availableMethods.push("EMAIL");
      }
      if (caps.smsOtp && profile.phoneVerifiedAt) {
        availableMethods.push("SMS");
      }

      return apiOk({
        requiresTwoFactor: true,
        challengeToken,
        availableMethods,
        maskedEmail: maskEmail(profile.email),
        maskedPhone: maskPhone(profile.phone),
      });
    }

    return createAuthenticatedLoginResponse(req, profile, profile.business);
  } catch (error) {
    console.error("Login error:", error);
    return apiError("Unable to sign in", 500);
  }
}
