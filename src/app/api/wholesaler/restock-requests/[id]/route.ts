import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { serializeDecimals } from "@/lib/utils";
import { parseBody, restockActionSchema } from "@/lib/validators";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const business = auth.ctx.business!;
  const existing = await prisma.restockRequest.findFirst({
    where: { id, wholesalerId: business.id },
    include: {
      shopkeeper: { select: { ownerProfileId: true } },
      product: { select: { name: true, sellingPrice: true } },
    },
  });

  if (!existing) {
    return NextResponse.json({ error: "Restock request not found" }, { status: 404 });
  }

  try {
    const body = await req.json();
    const parsed = parseBody(restockActionSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const d = parsed.data;
    if (d.action === "QUOTE") {
      if (d.quotedUnitPrice === undefined) {
        return NextResponse.json(
          { error: "Quoted unit price is required" },
          { status: 400 }
        );
      }
      const updated = await prisma.restockRequest.update({
        where: { id },
        data: {
          status: "QUOTED",
          availableQty: d.availableQty ?? existing.requestedQty,
          quotedUnitPrice: d.quotedUnitPrice,
          wholesalerResponse: d.wholesalerResponse ?? null,
          respondedAt: new Date(),
        },
        include: {
          shopkeeper: { select: { id: true, businessName: true, city: true } },
          product: { select: { id: true, name: true, brand: true, unit: true } },
        },
      });

      const itemLabel =
        existing.product?.name || existing.customProductName || "Requested stock";
      await createNotification({
        recipientProfileId: existing.shopkeeper.ownerProfileId,
        type: "RESTOCK_RESPONSE",
        title: `Quote Received: ${existing.requestNumber}`,
        message: `${business.businessName} quoted INR ${d.quotedUnitPrice}/${existing.unit} for ${itemLabel}. Confirm to place order.`,
        linkUrl: "/shopkeeper/restock-requests",
        relatedEntityType: "RestockRequest",
        relatedEntityId: updated.id,
      });

      return NextResponse.json(serializeDecimals({ request: updated }));
    }

    const rejected = await prisma.restockRequest.update({
      where: { id },
      data: {
        status: "REJECTED",
        availableQty: 0,
        wholesalerResponse: d.wholesalerResponse ?? "Stock currently unavailable.",
        respondedAt: new Date(),
      },
    });

    await createNotification({
      recipientProfileId: existing.shopkeeper.ownerProfileId,
      type: "RESTOCK_RESPONSE",
      title: `Restock Update: ${existing.requestNumber}`,
      message: `${business.businessName} marked this request unavailable.`,
      linkUrl: "/shopkeeper/restock-requests",
    });

    return NextResponse.json(serializeDecimals({ request: rejected }));
  } catch (error) {
    console.error("Patch restock error:", error);
    return NextResponse.json({ error: "Failed to respond to request" }, { status: 500 });
  }
}
