import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, parseJsonBody } from "@/lib/api-response";
import { prisma } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  getDeliveryCapabilities,
  sendTransactionalEmail,
} from "@/lib/services/messaging.service";

const forgotSchema = z.object({
  email: z.string().trim().email("Valid email is required").toLowerCase(),
});

export async function POST(req: NextRequest) {
  const limited = checkRateLimit(req, {
    key: "auth-forgot",
    limit: 10,
    windowMs: 15 * 60 * 1000,
  });
  if (!limited.allowed) return limited.response;

  try {
    const parsed = await parseJsonBody(req, forgotSchema);
    if (!parsed.ok) return parsed.response;

    const caps = getDeliveryCapabilities();
    let emailed = false;

    const profile = await prisma.profile.findUnique({
      where: { email: parsed.data.email },
    });

    if (profile) {
      const now = new Date();
      const windowStart = new Date(now.getTime() - 15 * 60 * 1000);
      const recentCount = await prisma.passwordResetToken.count({
        where: { profileId: profile.id, createdAt: { gt: windowStart } },
      });

      if (recentCount < 3) {
        const randomBytes = new Uint8Array(24);
        crypto.getRandomValues(randomBytes);
        const token = Array.from(randomBytes, (b) => b.toString(16).padStart(2, "0")).join("");
        const expiresAt = new Date(now.getTime() + 60 * 60 * 1000);

        await prisma.$transaction(async (tx) => {
          await tx.passwordResetToken.updateMany({
            where: { profileId: profile.id, usedAt: null },
            data: { usedAt: now },
          });
          await tx.passwordResetToken.create({
            data: {
              profileId: profile.id,
              token,
              expiresAt,
            },
          });
        });

        if (caps.emailOtp) {
          const sent = await sendTransactionalEmail({
            to: profile.email,
            subject: "VyaparSetu Password Reset Token",
            text: `Use this password reset token within 60 minutes: ${token}`,
            html: `<p>Use this password reset token within 60 minutes on VyaparSetu:</p><p style="font-family:monospace;font-size:16px;font-weight:bold;">${token}</p>`,
          });
          emailed = sent.sent;
        }
      }
    }

    return apiOk({
      ok: true,
      emailed,
      emailConfigured: caps.emailOtp,
      message: caps.emailOtp
        ? "If an account exists for that email, reset instructions have been sent."
        : "Reset token generated in system. Connect an email provider or use an OTP channel once configured.",
    });
  } catch (error) {
    console.error("Forgot password error:", error);
    return apiError("Unable to process request", 500);
  }
}
