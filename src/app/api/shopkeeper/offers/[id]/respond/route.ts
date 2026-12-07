import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { createOrderWorkflow } from "@/lib/business-ops";
import { prisma } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { serializeDecimals } from "@/lib/utils";
import { offerRespondSchema, parseBody } from "@/lib/validators";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const { id: offerId } = await context.params;
  const business = auth.ctx.business!;

  try {
    const body = await req.json();
    const parsed = parseBody(offerRespondSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const recipient = await prisma.offerRecipient.findUnique({
      where: {
        offerId_shopkeeperId: { offerId, shopkeeperId: business.id },
      },
      include: {
        offer: {
          include: {
            wholesaler: true,
            product: true,
          },
        },
      },
    });

    if (!recipient) {
      return NextResponse.json({ error: "Offer not found for your store" }, { status: 404 });
    }

    const offer = recipient.offer;
    if (parsed.data.responseStatus === "REJECTED") {
      const updated = await prisma.offerRecipient.update({
        where: { id: recipient.id },
        data: {
          responseStatus: "REJECTED",
          respondedAt: new Date(),
        },
      });
      return NextResponse.json(serializeDecimals({ recipient: updated }));
    }

    const qty = Math.max(
      parsed.data.requestedQuantity ?? offer.minQuantity,
      offer.minQuantity
    );

    const promoUnitPrice =
      offer.offerPrice !== null
        ? Number(offer.offerPrice)
        : offer.product
          ? Number(offer.product.sellingPrice)
          : 0;

    if (!offer.productId && promoUnitPrice <= 0) {
      return NextResponse.json(
        { error: "This informational announcement does not have an orderable item" },
        { status: 400 }
      );
    }

    const order = await createOrderWorkflow({
      wholesalerId: offer.wholesalerId,
      shopkeeperId: business.id,
      actorProfileId: auth.ctx.profile.id,
      source: "OFFER",
      paymentMethod: parsed.data.paymentMethod,
      notes: parsed.data.notes || `Promotional offer accepted: ${offer.title}`,
      items: [
        offer.productId
          ? {
              productId: offer.productId,
              quantity: qty,
              overrideUnitPrice: promoUnitPrice,
              bypassMoq: true,
            }
          : {
              productName: offer.title,
              unit: "bundle",
              quantity: qty,
              overrideUnitPrice: promoUnitPrice,
              bypassMoq: true,
              bypassStockCheck: true,
            },
      ],
    });

    const updatedRecipient = await prisma.offerRecipient.update({
      where: { id: recipient.id },
      data: {
        responseStatus: "ACCEPTED",
        requestedQuantity: qty,
        orderId: order.id,
        respondedAt: new Date(),
      },
    });

    await createNotification({
      recipientProfileId: offer.wholesaler.ownerProfileId,
      type: "OFFER",
      title: `Offer Accepted: ${offer.title}`,
      message: `${business.businessName} accepted your offer (${qty} units) — Order ${order.orderNumber} created.`,
      linkUrl: "/wholesaler/orders",
    });

    return NextResponse.json(
      serializeDecimals({ recipient: updatedRecipient, order }),
      { status: 201 }
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Failed to respond to offer";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
