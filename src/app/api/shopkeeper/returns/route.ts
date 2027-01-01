import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma, withRls } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { generateCode, serializeDecimals } from "@/lib/utils";
import { parseBody, returnRequestCreateSchema } from "@/lib/validators";

export async function GET() {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  const returns = await withRls(
    {
      profileId: auth.ctx.profile.id,
      businessId: business.id,
      role: "SHOPKEEPER",
    },
    (tx) =>
      tx.returnRequest.findMany({
        where: { shopkeeperId: business.id },
        include: {
          order: { select: { id: true, orderNumber: true, totalAmount: true } },
          wholesaler: { select: { id: true, businessName: true, city: true } },
        },
        orderBy: { createdAt: "desc" },
      })
  );

  return NextResponse.json(serializeDecimals({ returns }));
}

export async function POST(req: NextRequest) {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  try {
    const body = await req.json();
    const parsed = parseBody(returnRequestCreateSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const d = parsed.data;
    const order = await prisma.order.findFirst({
      where: { id: d.orderId, shopkeeperId: business.id },
      include: {
        wholesaler: { select: { id: true, businessName: true, ownerProfileId: true } },
        items: true,
      },
    });
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    if (order.status !== "DELIVERED") {
      return NextResponse.json(
        { error: "Returns and damage claims can only be filed for delivered orders" },
        { status: 400 }
      );
    }

    const computedItems = d.items.map((it) => {
      const taxable = Math.round(it.quantity * it.unitPrice * 100) / 100;
      const gst = Math.round(((taxable * it.gstRate) / 100) * 100) / 100;
      const creditLineTotal = Math.round((taxable + gst) * 100) / 100;
      return { ...it, taxable, gst, creditLineTotal };
    });
    const creditAmount = Math.round(
      computedItems.reduce((s, x) => s + x.creditLineTotal, 0) * 100
    ) / 100;

    if (creditAmount <= 0 || creditAmount > Number(order.totalAmount) + 1) {
      return NextResponse.json(
        { error: "Return claim value exceeds order total" },
        { status: 400 }
      );
    }

    const returnNumber = generateCode("RET");
    const created = await prisma.$transaction(async (tx) => {
      const r = await tx.returnRequest.create({
        data: {
          returnNumber,
          orderId: order.id,
          wholesalerId: order.wholesalerId,
          shopkeeperId: business.id,
          reason: d.reason,
          notes: d.notes ?? null,
          evidenceUrl: d.evidenceUrl ?? null,
          items: computedItems,
          creditAmount,
          status: "PENDING",
          requestedByProfileId: auth.ctx.profile.id,
        },
        include: {
          order: { select: { id: true, orderNumber: true } },
          wholesaler: { select: { id: true, businessName: true } },
        },
      });

      await createNotification(
        {
          recipientProfileId: order.wholesaler.ownerProfileId,
          type: "SYSTEM",
          title: `Return / Damage Claim ${returnNumber}`,
          message: `${business.businessName} raised a ${d.reason.toLowerCase()} claim of INR ${creditAmount.toFixed(2)} for order ${order.orderNumber}.`,
          linkUrl: "/wholesaler/returns",
          relatedEntityType: "ReturnRequest",
          relatedEntityId: r.id,
        },
        tx
      );

      return r;
    });

    return NextResponse.json(serializeDecimals({ returnRequest: created }), { status: 201 });
  } catch (error) {
    console.error("Create return error:", error);
    return NextResponse.json({ error: "Failed to file return claim" }, { status: 500 });
  }
}
