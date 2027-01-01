import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import {
  ORDER_SELECT_FULL,
  sanitizeOrderForRole,
  transitionOrderStatus,
} from "@/lib/business-ops";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";
import { parseBody, wholesalerOrderPatchSchema } from "@/lib/validators";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const order = await prisma.order.findFirst({
    where: { id, wholesalerId: auth.ctx.business!.id },
    include: ORDER_SELECT_FULL,
  });

  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  return NextResponse.json(
    serializeDecimals({ order: sanitizeOrderForRole(order, "WHOLESALER") })
  );
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const business = auth.ctx.business!;
  const owned = await prisma.order.findFirst({
    where: { id, wholesalerId: business.id },
    select: { id: true },
  });
  if (!owned) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  try {
    const body = await req.json();
    const parsed = parseBody(wholesalerOrderPatchSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const d = parsed.data;
    const order = await transitionOrderStatus({
      orderId: id,
      nextStatus: d.status,
      paymentStatus: d.paymentStatus,
      rejectionReason: d.rejectionReason,
      trackingNumber: d.trackingNumber,
      transporterName: d.transporterName,
      vehicleNumber: d.vehicleNumber,
      driverPhone: d.driverPhone,
      estimatedDeliveryDate: d.estimatedDeliveryDate,
      deliveryNote: d.deliveryNote,
      deliveryOtp: d.deliveryOtp,
      deliveryProofUrl: d.deliveryProofUrl,
      location: d.location,
      actorProfileId: auth.ctx.profile.id,
    });

    return NextResponse.json(
      serializeDecimals({ order: sanitizeOrderForRole(order, "WHOLESALER") })
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Failed to update order";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
