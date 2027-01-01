import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { applyKhataCreditAndReconcile } from "@/lib/services/khata.service";
import { generateCode, serializeDecimals } from "@/lib/utils";
import { parseBody, returnRequestResolveSchema } from "@/lib/validators";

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
    const parsed = parseBody(returnRequestResolveSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const existing = await prisma.returnRequest.findFirst({
      where: { id, wholesalerId: business.id },
      include: {
        order: { select: { id: true, orderNumber: true, paymentMethod: true } },
        shopkeeper: { select: { id: true, ownerProfileId: true, businessName: true } },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "Return request not found" }, { status: 404 });
    }
    if (existing.status !== "PENDING") {
      return NextResponse.json(
        { error: `Return claim is already ${existing.status.toLowerCase()}` },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const isApprove = d.action === "APPROVE_CREDIT";
    const creditNoteNumber = isApprove ? generateCode("CN") : null;

    const updated = await prisma.$transaction(async (tx) => {
      const claim = await tx.returnRequest.updateMany({
        where: { id: existing.id, status: "PENDING" },
        data: {
          status: isApprove ? "CREDITED" : "REJECTED",
          creditNoteNumber,
          wholesalerNote: d.wholesalerNote ?? null,
          resolvedByProfileId: auth.ctx.profile.id,
          resolvedAt: new Date(),
        },
      });
      if (claim.count === 0) {
        throw new Error("Return claim updated concurrently");
      }

      if (isApprove && creditNoteNumber) {
        await applyKhataCreditAndReconcile(tx, {
          wholesalerId: business.id,
          shopkeeperId: existing.shopkeeperId,
          amount: Number(existing.creditAmount),
          paymentMode: existing.order.paymentMethod,
          referenceNo: creditNoteNumber,
          description: `Credit Note ${creditNoteNumber} for ${existing.returnNumber} (Order ${existing.order.orderNumber})`,
          actorProfileId: auth.ctx.profile.id,
        });
      }

      await createNotification(
        {
          recipientProfileId: existing.shopkeeper.ownerProfileId,
          type: "SYSTEM",
          title: isApprove
            ? `Credit Note ${creditNoteNumber} Issued`
            : `Return Claim ${existing.returnNumber} Rejected`,
          message: isApprove
            ? `${business.businessName} approved your return ${existing.returnNumber} and credited INR ${Number(existing.creditAmount).toFixed(2)} to your Khata.`
            : `${business.businessName} rejected claim ${existing.returnNumber}: ${d.wholesalerNote || "See return details"}.`,
          linkUrl: "/shopkeeper/history",
        },
        tx
      );

      return tx.returnRequest.findUniqueOrThrow({ where: { id: existing.id } });
    });

    return NextResponse.json(serializeDecimals({ returnRequest: updated }));
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Failed to process return";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
