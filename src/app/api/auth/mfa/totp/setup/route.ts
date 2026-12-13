import { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api-response";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import { createTotpEnrollment } from "@/lib/services/totp.service";

export async function POST(req: NextRequest) {
  const limited = checkRateLimit(req, {
    key: "mfa-totp-setup",
    limit: 10,
    windowMs: 15 * 60 * 1000,
  });
  if (!limited.allowed) return limited.response;

  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const profile = auth.ctx.profile;
  if (profile.totpEnabled) {
    return apiError("Google Authenticator 2FA is already enabled on this account", 400);
  }

  try {
    const enrollment = await createTotpEnrollment(profile.email);
    await prisma.profile.update({
      where: { id: profile.id },
      data: { totpTempSecretEnc: enrollment.encryptedSecret },
    });

    return apiOk({
      qrDataUrl: enrollment.qrDataUrl,
      manualSecret: enrollment.secret,
      otpauthUri: enrollment.otpauthUri,
    });
  } catch (error) {
    console.error("TOTP setup error:", error);
    return apiError("Unable to initialize Google Authenticator setup", 500);
  }
}
