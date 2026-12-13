import { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api-response";
import {
  clearTempAuthCookie,
  MFA_PENDING_COOKIE,
  verifyMfaChallengeToken,
} from "@/lib/auth-token";
import { prisma } from "@/lib/db";
import { getDeliveryCapabilities } from "@/lib/services/messaging.service";
import { maskEmail, maskPhone } from "@/lib/services/otp.service";

export async function GET(req: NextRequest) {
  const challengeToken = req.cookies.get(MFA_PENDING_COOKIE)?.value;
  if (!challengeToken) {
    return apiError("No pending 2FA sign-in session found", 401);
  }

  const challenge = await verifyMfaChallengeToken(challengeToken);
  if (!challenge) {
    const res = apiError("2FA session expired. Please sign in again.", 401);
    clearTempAuthCookie(res, MFA_PENDING_COOKIE);
    return res;
  }

  const profile = await prisma.profile.findUnique({
    where: { id: challenge.sub },
  });
  if (!profile || profile.status !== "ACTIVE" || !profile.totpEnabled) {
    const res = apiError("Account unavailable", 403);
    clearTempAuthCookie(res, MFA_PENDING_COOKIE);
    return res;
  }

  const caps = getDeliveryCapabilities();
  const availableMethods: Array<"TOTP" | "BACKUP_CODE" | "EMAIL" | "SMS"> = [
    "TOTP",
    "BACKUP_CODE",
  ];
  if (caps.emailOtp && profile.emailVerifiedAt) availableMethods.push("EMAIL");
  if (caps.smsOtp && profile.phoneVerifiedAt) availableMethods.push("SMS");

  const res = apiOk({
    requiresTwoFactor: true,
    challengeToken,
    availableMethods,
    maskedEmail: maskEmail(profile.email),
    maskedPhone: maskPhone(profile.phone),
  });
  clearTempAuthCookie(res, MFA_PENDING_COOKIE);
  return res;
}
