import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { createOrderWorkflow } from "@/lib/business-ops";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";
import { parseBody, restockConfirmSchema } from "@/lib/validators";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const business = auth.ctx.business!;

  try {
    const body = await req.json();
    const parsed = parseBody(restockConfirmSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const rr = await prisma.restockRequest.findFirst({
      where: { id, shopkeeperId: business.id },
      include: { product: true },
    });
    if (!rr) {
      return NextResponse.json({ error: "Restock request not found" }, { status: 404 });
    }
    if (rr.status !== "QUOTED") {
      return NextResponse.json(
        { error: "Only quoted restock requests can be confirmed into an order" },
        { status: 400 }
      );
    }

    const qty = parsed.data.quantity ?? rr.availableQty ?? rr.requestedQty;
    const unitPrice = rr.quotedUnitPrice
      ? Number(rr.quotedUnitPrice)
      : rr.product
        ? Number(rr.product.sellingPrice)
        : 0;

    if (unitPrice <= 0) {
      return NextResponse.json({ error: "Invalid quoted unit price" }, { status: 400 });
    }

    const order = await createOrderWorkflow({
      wholesalerId: rr.wholesalerId,
      shopkeeperId: business.id,
      actorProfileId: auth.ctx.profile.id,
      source: "RESTOCK",
      paymentMethod: parsed.data.paymentMethod,
      notes: parsed.data.notes ?? `Confirmed from Restock Request ${rr.requestNumber}`,
      items: [
        rr.productId
          ? {
              productId: rr.productId,
              quantity: qty,
              overrideUnitPrice: unitPrice,
              bypassMoq: true,
              bypassStockCheck: true,
            }
          : {
              productName: rr.customProductName || "Custom Restock Item",
              unit: rr.unit,
              quantity: qty,
              overrideUnitPrice: unitPrice,
              bypassMoq: true,
              bypassStockCheck: true,
            },
      ],
    });

    const updated = await prisma.restockRequest.update({
      where: { id: rr.id },
      data: {
        status: "CONVERTED",
        convertedOrderId: order.id,
        confirmedAt: new Date(),
      },
      include: {
        wholesaler: { select: { id: true, businessName: true, city: true } },
        product: { select: { id: true, name: true, unit: true } },
      },
    });

    return NextResponse.json(
      serializeDecimals({ request: updated, order }),
      { status: 201 }
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Failed to confirm restock quote";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
