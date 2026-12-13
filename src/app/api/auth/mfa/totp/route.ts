import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, parseJsonBody } from "@/lib/api-response";
import { requireApiSession, verifyPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import { revokeOtherSessions } from "@/lib/services/session.service";
import { decryptTotpSecret, verifyTotpCode } from "@/lib/services/totp.service";

const disableSchema = z.object({
  password: z.string().min(1).max(100).optional(),
  code: z.string().trim().min(6).max(16).optional(),
});

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const p = auth.ctx.profile;
  return apiOk({
    totpEnabled: p.totpEnabled,
    totpEnabledAt: p.totpEnabledAt,
    remainingBackupCodes: p.totpBackupHashes.length,
    emailVerifiedAt: p.emailVerifiedAt,
    phoneVerifiedAt: p.phoneVerifiedAt,
  });
}

export async function DELETE(req: NextRequest) {
  const limited = checkRateLimit(req, {
    key: "mfa-totp-disable",
    limit: 10,
    windowMs: 15 * 60 * 1000,
  });
  if (!limited.allowed) return limited.response;

  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const profile = auth.ctx.profile;
  if (!profile.totpEnabled) {
    return apiError("Google Authenticator 2FA is not currently enabled", 400);
  }

  const parsed = await parseJsonBody(req, disableSchema);
  if (!parsed.ok) return parsed.response;

  const { password, code } = parsed.data;
  if (!password && !code) {
    return apiError("Enter your current password or 6-digit Authenticator code to disable 2FA", 400);
  }

  let verified = false;
  if (password) {
    verified = await verifyPassword(password, profile.passwordHash);
  } else if (code && profile.totpSecretEnc) {
    try {
      const secret = decryptTotpSecret(profile.totpSecretEnc);
      verified = verifyTotpCode(secret, code);
    } catch {
      verified = false;
    }
  }

  if (!verified) {
    return apiError("Invalid password or Authenticator verification code", 403);
  }

  await prisma.profile.update({
    where: { id: profile.id },
    data: {
      totpEnabled: false,
      totpSecretEnc: null,
      totpTempSecretEnc: null,
      totpBackupHashes: [],
      totpEnabledAt: null,
    },
  });

  await revokeOtherSessions(profile.id, auth.ctx.session.sid);

  return apiOk({ ok: true, totpEnabled: false });
}
