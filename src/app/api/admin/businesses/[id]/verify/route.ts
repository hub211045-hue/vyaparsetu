import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { serializeDecimals } from "@/lib/utils";
import { parseBody } from "@/lib/validators";

const verifySchema = z.object({
  verificationStatus: z.enum(["PENDING", "VERIFIED", "REJECTED"]),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["ADMIN"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  try {
    const body = await req.json();
    const parsed = parseBody(verifySchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const d = parsed.data;
    const isVerified = d.verificationStatus === "VERIFIED";

    const business = await prisma.$transaction(async (tx) => {
      const updated = await tx.business.update({
        where: { id },
        data: {
          verificationStatus: d.verificationStatus,
          verifiedAt: isVerified ? new Date() : null,
          verifiedBy: isVerified ? auth.ctx.profile.id : null,
          ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
        },
        include: {
          ownerProfile: {
            select: { id: true, fullName: true, email: true, role: true },
          },
        },
      });

      await tx.profile.update({
        where: { id: updated.ownerProfileId },
        data: { isVerified },
      });

      await createNotification(
        {
          recipientProfileId: updated.ownerProfileId,
          type: "SYSTEM",
          title: `Business Verification: ${d.verificationStatus}`,
          message: isVerified
            ? `Congratulations! ${updated.businessName} is now a verified VyaparSetu partner.`
            : `${updated.businessName} verification status changed to ${d.verificationStatus}.`,
          linkUrl:
            updated.type === "WHOLESALER" ? "/wholesaler" : "/shopkeeper",
          relatedEntityType: "Business",
          relatedEntityId: updated.id,
        },
        tx
      );

      return updated;
    });

    return NextResponse.json(serializeDecimals({ business }));
  } catch (error) {
    console.error("Verify business error:", error);
    return NextResponse.json({ error: "Failed to verify business" }, { status: 500 });
  }
}
