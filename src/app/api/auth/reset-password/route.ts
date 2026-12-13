import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api-response";
import { clearSessionCookieOnResponse, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import { normalizePhoneNumber } from "@/lib/services/messaging.service";
import { verifyAndConsumeOtp } from "@/lib/services/otp.service";

const tokenResetSchema = z.object({
  token: z.string().trim().min(10, "Invalid reset token").max(200),
  password: z.string().min(6, "Password must be at least 6 characters").max(100),
});

const otpResetSchema = z.object({
  channel: z.enum(["EMAIL", "SMS"]),
  identifier: z.string().trim().min(3).max(160),
  code: z.string().trim().min(6, "Enter 6-digit OTP").max(12),
  password: z.string().min(6, "Password must be at least 6 characters").max(100),
});

const resetSchema = z.union([tokenResetSchema, otpResetSchema]);

export async function POST(req: NextRequest) {
  const limited = checkRateLimit(req, {
    key: "auth-reset",
    limit: 10,
    windowMs: 15 * 60 * 1000,
  });
  if (!limited.allowed) return limited.response;

  try {
    const parsed = await parseJsonBody(req, resetSchema);
    if (!parsed.ok) return parsed.response;

    const now = new Date();
    const passwordHash = await hashPassword(parsed.data.password);

    if ("token" in parsed.data) {
      const record = await prisma.passwordResetToken.findUnique({
        where: { token: parsed.data.token },
      });

      if (!record || record.usedAt || record.expiresAt < now) {
        return NextResponse.json(
          { error: "Reset token is invalid or has expired" },
          { status: 400 }
        );
      }

      const updated = await prisma.$transaction(async (tx) => {
        const claimed = await tx.passwordResetToken.updateMany({
          where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
          data: { usedAt: now },
        });
        if (claimed.count === 0) return false;

        await tx.profile.update({
          where: { id: record.profileId },
          data: { passwordHash },
        });
        await tx.userSession.updateMany({
          where: { profileId: record.profileId, revokedAt: null },
          data: { revokedAt: now },
        });
        return true;
      });

      if (!updated) {
        return NextResponse.json(
          { error: "Reset token is invalid or has expired" },
          { status: 400 }
        );
      }

      const response = NextResponse.json({
        ok: true,
        message: "Password updated successfully",
      });
      clearSessionCookieOnResponse(response);
      return response;
    }

    // OTP-based password reset (real Email OTP or SMS OTP)
    const { channel, identifier, code } = parsed.data;
    let targetProfile = null;
    if (channel === "EMAIL") {
      targetProfile = await prisma.profile.findUnique({
        where: { email: identifier.toLowerCase() },
      });
    } else {
      const normalized = normalizePhoneNumber(identifier);
      if (normalized) {
        const matches = await prisma.profile.findMany({
          where: {
            phoneVerifiedAt: { not: null },
            phone: { in: [normalized, normalized.replace(/^\+91/, ""), normalized.replace(/^\+/, "")] },
          },
          take: 2,
        });
        if (matches.length === 1) targetProfile = matches[0];
      }
    }

    if (!targetProfile || targetProfile.status !== "ACTIVE") {
      return NextResponse.json({ error: "Invalid OTP or account unavailable" }, { status: 400 });
    }

    const otpCheck = await verifyAndConsumeOtp({
      profileId: targetProfile.id,
      channel,
      purpose: "PASSWORD_RESET",
      code,
    });
    if (!otpCheck.ok) {
      return NextResponse.json({ error: otpCheck.error }, { status: 400 });
    }

    await prisma.$transaction(async (tx) => {
      await tx.profile.update({
        where: { id: targetProfile.id },
        data: { passwordHash },
      });
      await tx.userSession.updateMany({
        where: { profileId: targetProfile.id, revokedAt: null },
        data: { revokedAt: now },
      });
    });

    const response = NextResponse.json({
      ok: true,
      message: "Password updated successfully",
    });
    clearSessionCookieOnResponse(response);
    return response;
  } catch (error) {
    console.error("Reset password error:", error);
    return NextResponse.json({ error: "Unable to reset password" }, { status: 500 });
  }
}
