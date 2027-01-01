import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { applyKhataCreditAndReconcile } from "@/lib/services/khata.service";
import { serializeDecimals } from "@/lib/utils";
import { khataSettlementReviewSchema, parseBody } from "@/lib/validators";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const business = auth.ctx.business!;
  try {
    const body = await req.json();
    const parsed = parseBody(khataSettlementReviewSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const existing = await prisma.khataSettlement.findFirst({
      where: { id, wholesalerId: business.id },
      include: {
        shopkeeper: { select: { ownerProfileId: true, businessName: true } },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "Settlement request not found" }, { status: 404 });
    }
    if (existing.status !== "PENDING") {
      return NextResponse.json(
        { error: `Settlement already ${existing.status.toLowerCase()}` },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const updated = await prisma.$transaction(async (tx) => {
      const claim = await tx.khataSettlement.updateMany({
        where: { id: existing.id, status: "PENDING" },
        data: {
          status: d.action === "VERIFY" ? "VERIFIED" : "REJECTED",
          verifiedByProfileId: auth.ctx.profile.id,
          verifiedAt: new Date(),
          rejectionReason: d.action === "REJECT" ? d.rejectionReason || "Payment reference unverified" : null,
        },
      });
      if (claim.count === 0) {
        throw new Error("Settlement was updated concurrently");
      }

      if (d.action === "VERIFY") {
        await applyKhataCreditAndReconcile(tx, {
          wholesalerId: business.id,
          shopkeeperId: existing.shopkeeperId,
          amount: Number(existing.amount),
          paymentMode: existing.paymentMode,
          referenceNo: existing.utrReference,
          description: `Verified settlement ${existing.settlementNumber} (${existing.paymentMode})`,
          actorProfileId: auth.ctx.profile.id,
        });
      }

      await createNotification(
        {
          recipientProfileId: existing.shopkeeper.ownerProfileId,
          type: "SYSTEM",
          title:
            d.action === "VERIFY"
              ? `Payment Verified (${existing.settlementNumber})`
              : `Payment Rejected (${existing.settlementNumber})`,
          message:
            d.action === "VERIFY"
              ? `${business.businessName} verified INR ${Number(existing.amount).toFixed(2)} (Ref: ${existing.utrReference}) and credited your Khata.`
              : `${business.businessName} could not verify payment ${existing.utrReference}: ${d.rejectionReason || "Check UTR and resubmit"}.`,
          linkUrl: "/shopkeeper/history",
        },
        tx
      );

      return tx.khataSettlement.findUniqueOrThrow({ where: { id: existing.id } });
    });

    return NextResponse.json(serializeDecimals({ settlement: updated }));
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Failed to review settlement";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
