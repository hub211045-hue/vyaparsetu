import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, parseJsonBody } from "@/lib/api-response";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  decryptTotpSecret,
  generateBackupCodes,
  verifyTotpCode,
} from "@/lib/services/totp.service";

const verifyTotpSchema = z.object({
  code: z.string().trim().min(6, "Enter the 6-digit code").max(12),
});

export async function POST(req: NextRequest) {
  const limited = checkRateLimit(req, {
    key: "mfa-totp-verify",
    limit: 15,
    windowMs: 15 * 60 * 1000,
  });
  if (!limited.allowed) return limited.response;

  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const parsed = await parseJsonBody(req, verifyTotpSchema);
  if (!parsed.ok) return parsed.response;

  const profile = auth.ctx.profile;
  if (!profile.totpTempSecretEnc) {
    return apiError("No pending Google Authenticator setup found. Click Set Up first.", 400);
  }

  let secret: string;
  try {
    secret = decryptTotpSecret(profile.totpTempSecretEnc);
  } catch {
    return apiError("Pending setup expired. Please restart Google Authenticator setup.", 400);
  }

  if (!verifyTotpCode(secret, parsed.data.code)) {
    return apiError("Incorrect 6-digit code. Make sure device time is synced and retry.", 400);
  }

  const { plainCodes, hashes } = generateBackupCodes(8);
  const now = new Date();

  await prisma.profile.update({
    where: { id: profile.id },
    data: {
      totpEnabled: true,
      totpSecretEnc: profile.totpTempSecretEnc,
      totpTempSecretEnc: null,
      totpBackupHashes: hashes,
      totpEnabledAt: now,
    },
  });

  return apiOk({
    ok: true,
    totpEnabled: true,
    totpEnabledAt: now,
    backupCodes: plainCodes,
  });
}
