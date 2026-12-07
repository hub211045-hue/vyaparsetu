import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { generateCode, serializeDecimals } from "@/lib/utils";
import { parseBody, restockCreateSchema } from "@/lib/validators";

export async function GET() {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const requests = await prisma.restockRequest.findMany({
    where: { shopkeeperId: auth.ctx.business!.id },
    include: {
      wholesaler: {
        select: { id: true, businessName: true, city: true, phone: true },
      },
      product: {
        select: { id: true, name: true, brand: true, unit: true, sellingPrice: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(serializeDecimals({ requests }));
}

export async function POST(req: NextRequest) {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  try {
    const body = await req.json();
    const parsed = parseBody(restockCreateSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const d = parsed.data;
    if (!d.productId && !d.customProductName) {
      return NextResponse.json(
        { error: "Select a catalog product or enter a custom item name" },
        { status: 400 }
      );
    }

    const conn = await prisma.shopkeeperWholesalerConnection.findUnique({
      where: {
        wholesalerId_shopkeeperId: {
          wholesalerId: d.wholesalerId,
          shopkeeperId: business.id,
        },
      },
      include: { wholesaler: true },
    });

    if (!conn || conn.status !== "ACCEPTED") {
      return NextResponse.json(
        { error: "You must be connected with this wholesaler to request restock" },
        { status: 403 }
      );
    }

    let resolvedUnit = d.unit;
    if (d.productId) {
      const prod = await prisma.product.findFirst({
        where: { id: d.productId, wholesalerId: d.wholesalerId },
      });
      if (!prod) {
        return NextResponse.json({ error: "Selected product not found" }, { status: 404 });
      }
      resolvedUnit = prod.unit;
    }

    const request = await prisma.restockRequest.create({
      data: {
        requestNumber: generateCode("RR"),
        wholesalerId: d.wholesalerId,
        shopkeeperId: business.id,
        productId: d.productId ?? null,
        customProductName: d.customProductName ?? null,
        customDescription: d.customDescription ?? null,
        unit: resolvedUnit,
        requestedQty: d.requestedQty,
        notes: d.notes ?? null,
        status: "PENDING",
      },
      include: {
        wholesaler: { select: { id: true, businessName: true, city: true } },
        product: { select: { id: true, name: true, brand: true, unit: true } },
      },
    });

    await createNotification({
      recipientProfileId: conn.wholesaler.ownerProfileId,
      type: "RESTOCK_REQUEST",
      title: `Restock Inquiry ${request.requestNumber}`,
      message: `${business.businessName} requested ${d.requestedQty} ${resolvedUnit} of ${request.product?.name || d.customProductName}.`,
      linkUrl: "/wholesaler/restock-requests",
      relatedEntityType: "RestockRequest",
      relatedEntityId: request.id,
    });

    return NextResponse.json(serializeDecimals({ request }), { status: 201 });
  } catch (error) {
    console.error("Create restock request error:", error);
    return NextResponse.json({ error: "Failed to submit restock request" }, { status: 500 });
  }
}
