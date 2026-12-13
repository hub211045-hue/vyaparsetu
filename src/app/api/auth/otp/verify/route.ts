import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, parseJsonBody } from "@/lib/api-response";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyAndConsumeOtp } from "@/lib/services/otp.service";

const verifyOtpSchema = z.object({
  channel: z.enum(["EMAIL", "SMS"]),
  purpose: z.enum(["EMAIL_VERIFY", "PHONE_VERIFY"]),
  code: z.string().trim().min(6, "Enter 6-digit OTP").max(12),
});

export async function POST(req: NextRequest) {
  const limited = checkRateLimit(req, {
    key: "auth-otp-verify",
    limit: 15,
    windowMs: 15 * 60 * 1000,
  });
  if (!limited.allowed) return limited.response;

  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const parsed = await parseJsonBody(req, verifyOtpSchema);
  if (!parsed.ok) return parsed.response;

  const { channel, purpose, code } = parsed.data;
  if (
    (purpose === "EMAIL_VERIFY" && channel !== "EMAIL") ||
    (purpose === "PHONE_VERIFY" && channel !== "SMS")
  ) {
    return apiError("Channel does not match verification purpose", 400);
  }

  const check = await verifyAndConsumeOtp({
    profileId: auth.ctx.profile.id,
    channel,
    purpose,
    code,
  });

  if (!check.ok) {
    return apiError(check.error, 400);
  }

  const now = new Date();
  const updated = await prisma.profile.update({
    where: { id: auth.ctx.profile.id },
    data:
      purpose === "EMAIL_VERIFY"
        ? { emailVerifiedAt: now }
        : { phone: check.destination, phoneVerifiedAt: now },
    select: {
      emailVerifiedAt: true,
      phoneVerifiedAt: true,
      phone: true,
    },
  });

  return apiOk({
    ok: true,
    verified: true,
    ...updated,
  });
}
