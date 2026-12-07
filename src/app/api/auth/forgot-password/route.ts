import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, parseJsonBody } from "@/lib/api-response";
import { prisma } from "@/lib/db";

const forgotSchema = z.object({
  email: z.string().trim().email("Valid email is required").toLowerCase(),
});

export async function POST(req: NextRequest) {
  try {
    const parsed = await parseJsonBody(req, forgotSchema);
    if (!parsed.ok) return parsed.response;

    const profile = await prisma.profile.findUnique({
      where: { email: parsed.data.email },
    });

    if (profile) {
      const randomBytes = new Uint8Array(24);
      crypto.getRandomValues(randomBytes);
      const token = Array.from(randomBytes, (b) => b.toString(16).padStart(2, "0")).join("");
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

      await prisma.passwordResetToken.create({
        data: {
          profileId: profile.id,
          token,
          expiresAt,
        },
      });
    }

    return apiOk({
      ok: true,
      message:
        "If an account exists for that email, a password reset token has been generated in the system.",
    });
  } catch (error) {
    console.error("Forgot password error:", error);
    return apiError("Unable to process request", 500);
  }
}
