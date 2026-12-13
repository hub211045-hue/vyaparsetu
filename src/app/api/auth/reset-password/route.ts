import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api-response";
import { clearSessionCookieOnResponse, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";

const resetSchema = z.object({
  token: z.string().trim().min(10, "Invalid reset token").max(200),
  password: z.string().min(6, "Password must be at least 6 characters").max(100),
});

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
    const record = await prisma.passwordResetToken.findUnique({
      where: { token: parsed.data.token },
    });

    if (!record || record.usedAt || record.expiresAt < now) {
      return NextResponse.json(
        { error: "Reset token is invalid or has expired" },
        { status: 400 }
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);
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
  } catch (error) {
    console.error("Reset password error:", error);
    return NextResponse.json({ error: "Unable to reset password" }, { status: 500 });
  }
}
