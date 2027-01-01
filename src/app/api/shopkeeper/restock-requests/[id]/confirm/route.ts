import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { createOrderWorkflowInTx, sanitizeOrderForRole } from "@/lib/business-ops";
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

    const result = await prisma.$transaction(async (tx) => {
      const rr = await tx.restockRequest.findFirst({
        where: { id, shopkeeperId: business.id },
        include: { product: true },
      });
      if (!rr) {
        return { error: "Restock request not found", status: 404 as const };
      }
      if (rr.status !== "QUOTED") {
        return {
          error: "Only quoted restock requests can be confirmed into an order",
          status: 400 as const,
        };
      }

      const qty = parsed.data.quantity ?? rr.availableQty ?? rr.requestedQty;
      if (rr.availableQty !== null && qty > rr.availableQty) {
        return {
          error: `Requested quantity exceeds quoted available stock (${rr.availableQty} ${rr.unit})`,
          status: 400 as const,
        };
      }

      const unitPrice = rr.quotedUnitPrice
        ? Number(rr.quotedUnitPrice)
        : rr.product
          ? Number(rr.product.sellingPrice)
          : 0;

      if (unitPrice <= 0) {
        return { error: "Invalid quoted unit price", status: 400 as const };
      }

      const claimed = await tx.restockRequest.updateMany({
        where: { id: rr.id, shopkeeperId: business.id, status: "QUOTED" },
        data: {
          status: "CONVERTED",
          confirmedAt: new Date(),
        },
      });
      if (claimed.count === 0) {
        return {
          error: "This restock quote has already been confirmed",
          status: 409 as const,
        };
      }

      const order = await createOrderWorkflowInTx(tx, {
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

      const updated = await tx.restockRequest.update({
        where: { id: rr.id },
        data: { convertedOrderId: order.id },
        include: {
          wholesaler: { select: { id: true, businessName: true, city: true } },
          product: { select: { id: true, name: true, unit: true } },
        },
      });

      return {
        status: 201 as const,
        payload: {
          request: updated,
          order: sanitizeOrderForRole(order, "SHOPKEEPER"),
        },
      };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(serializeDecimals(result.payload), { status: result.status });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Failed to confirm restock quote";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
