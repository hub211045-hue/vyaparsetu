import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import {
  createOrderWorkflow,
  ORDER_SELECT_FULL,
  sanitizeOrderForRole,
  transitionOrderStatus,
} from "@/lib/business-ops";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";
import { parseBody, shopkeeperOrderPatchSchema } from "@/lib/validators";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const order = await prisma.order.findFirst({
    where: { id, shopkeeperId: auth.ctx.business!.id },
    include: ORDER_SELECT_FULL,
  });

  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  return NextResponse.json(
    serializeDecimals({ order: sanitizeOrderForRole(order, "SHOPKEEPER") })
  );
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const business = auth.ctx.business!;
  const existing = await prisma.order.findFirst({
    where: { id, shopkeeperId: business.id },
    include: { items: true },
  });

  if (!existing) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  try {
    const body = await req.json();
    const parsed = parseBody(shopkeeperOrderPatchSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    if (parsed.data.action === "CANCEL") {
      if (existing.status !== "PENDING") {
        return NextResponse.json(
          { error: "Only pending orders can be cancelled by the shopkeeper" },
          { status: 400 }
        );
      }

      const order = await transitionOrderStatus({
        orderId: existing.id,
        nextStatus: "CANCELLED",
        expectedCurrentStatuses: ["PENDING"],
        deliveryNote: parsed.data.notes || "Cancelled by shopkeeper before acceptance.",
        actorProfileId: auth.ctx.profile.id,
      });

      return NextResponse.json(
        serializeDecimals({ order: sanitizeOrderForRole(order, "SHOPKEEPER") })
      );
    }

    // REORDER
    const catalogItems = existing.items.filter((i) => Boolean(i.productId));
    if (catalogItems.length === 0) {
      return NextResponse.json(
        { error: "This order contains custom quoted items; use Restock Requests to re-quote." },
        { status: 400 }
      );
    }

    const order = await createOrderWorkflow({
      wholesalerId: existing.wholesalerId,
      shopkeeperId: business.id,
      actorProfileId: auth.ctx.profile.id,
      source: "REORDER",
      paymentMethod: parsed.data.paymentMethod ?? existing.paymentMethod,
      deliveryAddress: existing.deliveryAddress,
      notes: parsed.data.notes ?? `Repeat order of ${existing.orderNumber}`,
      items: catalogItems.map((i) => ({
        productId: i.productId!,
        quantity: i.quantity,
      })),
    });

    return NextResponse.json(
      serializeDecimals({ order: sanitizeOrderForRole(order, "SHOPKEEPER") }),
      { status: 201 }
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Action failed";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
