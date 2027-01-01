import { NextRequest, NextResponse } from "next/server";
import type { OrderStatus } from "@prisma/client";
import { requireApiSession } from "@/lib/auth";
import {
  createOrderWorkflow,
  ORDER_SELECT_FULL,
  sanitizeOrderForRole,
} from "@/lib/business-ops";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";
import { createOrderSchema, parseBody } from "@/lib/validators";

export async function GET(req: NextRequest) {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const statusParam = req.nextUrl.searchParams.get("status")?.trim();
  const statusFilter =
    statusParam && statusParam !== "ALL"
      ? (statusParam as OrderStatus)
      : undefined;

  const orders = await prisma.order.findMany({
    where: {
      shopkeeperId: auth.ctx.business!.id,
      ...(statusFilter ? { status: statusFilter } : {}),
    },
    include: ORDER_SELECT_FULL,
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(
    serializeDecimals({
      orders: orders.map((o) => sanitizeOrderForRole(o, "SHOPKEEPER")),
      shopkeeperState: auth.ctx.business!.state,
    })
  );
}

export async function POST(req: NextRequest) {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  try {
    const body = await req.json();
    const parsed = parseBody(createOrderSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const d = parsed.data;
    const order = await createOrderWorkflow({
      wholesalerId: d.wholesalerId,
      shopkeeperId: business.id,
      actorProfileId: auth.ctx.profile.id,
      source: "CATALOGUE",
      paymentMethod: d.paymentMethod,
      deliveryAddress: d.deliveryAddress,
      notes: d.notes,
      items: d.items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
    });

    return NextResponse.json(
      serializeDecimals({ order: sanitizeOrderForRole(order, "SHOPKEEPER") }),
      { status: 201 }
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Failed to place order";
    const status = msg.includes("authorized") || msg.includes("accepted connection") ? 403 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
