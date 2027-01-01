import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { createOrderWorkflowInTx, sanitizeOrderForRole } from "@/lib/business-ops";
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

    const now = new Date();
    const result = await prisma.$transaction(async (tx) => {
      const recipient = await tx.offerRecipient.findUnique({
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
        return { error: "Offer not found for your store", status: 404 as const };
      }

      if (recipient.responseStatus !== "PENDING") {
        return { error: "Offer has already been responded to", status: 409 as const };
      }

      const offer = recipient.offer;
      if (!offer.isActive || offer.validFrom > now || offer.validUntil < now) {
        return { error: "This promotional offer is inactive or has expired", status: 400 as const };
      }

      if (parsed.data.responseStatus === "REJECTED") {
        const claimed = await tx.offerRecipient.updateMany({
          where: { id: recipient.id, responseStatus: "PENDING" },
          data: {
            responseStatus: "REJECTED",
            respondedAt: now,
          },
        });
        if (claimed.count === 0) {
          return { error: "Offer has already been responded to", status: 409 as const };
        }
        const updated = await tx.offerRecipient.findUniqueOrThrow({
          where: { id: recipient.id },
        });
        return { status: 200 as const, payload: { recipient: updated } };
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
        return {
          error: "This informational announcement does not have an orderable item",
          status: 400 as const,
        };
      }

      const claimed = await tx.offerRecipient.updateMany({
        where: { id: recipient.id, responseStatus: "PENDING" },
        data: {
          responseStatus: "ACCEPTED",
          requestedQuantity: qty,
          respondedAt: now,
        },
      });
      if (claimed.count === 0) {
        return { error: "Offer has already been responded to", status: 409 as const };
      }

      const order = await createOrderWorkflowInTx(tx, {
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

      const updatedRecipient = await tx.offerRecipient.update({
        where: { id: recipient.id },
        data: { orderId: order.id },
      });

      await createNotification(
        {
          recipientProfileId: offer.wholesaler.ownerProfileId,
          type: "OFFER",
          title: `Offer Accepted: ${offer.title}`,
          message: `${business.businessName} accepted your offer (${qty} units) — Order ${order.orderNumber} created.`,
          linkUrl: "/wholesaler/orders",
        },
        tx
      );

      return {
        status: 201 as const,
        payload: {
          recipient: updatedRecipient,
          order: sanitizeOrderForRole(order, "SHOPKEEPER"),
        },
      };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(serializeDecimals(result.payload), { status: result.status });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Failed to respond to offer";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
