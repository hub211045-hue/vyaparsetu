import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma, withRls } from "@/lib/db";
import { createBulkNotifications } from "@/lib/notifications";
import { serializeDecimals } from "@/lib/utils";
import { offerCreateSchema, parseBody } from "@/lib/validators";

export async function GET() {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  const offers = await withRls(
    {
      profileId: auth.ctx.profile.id,
      businessId: business.id,
      role: "WHOLESALER",
    },
    (tx) =>
      tx.productOffer.findMany({
        where: { wholesalerId: business.id },
        include: {
          product: {
            select: {
              id: true,
              name: true,
              brand: true,
              unit: true,
              imageUrl: true,
              sellingPrice: true,
            },
          },
          recipients: {
            include: {
              shopkeeper: { select: { id: true, businessName: true, city: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      })
  );

  return NextResponse.json(serializeDecimals({ offers }));
}

export async function POST(req: NextRequest) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  try {
    const body = await req.json();
    const parsed = parseBody(offerCreateSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const d = parsed.data;
    const validUntilDate = new Date(d.validUntil);
    if (Number.isNaN(validUntilDate.getTime())) {
      return NextResponse.json({ error: "Invalid validUntil date" }, { status: 400 });
    }

    if (d.productId) {
      const prod = await prisma.product.findFirst({
        where: { id: d.productId, wholesalerId: business.id },
      });
      if (!prod) {
        return NextResponse.json({ error: "Selected product not found" }, { status: 404 });
      }
    }

    const connected = await prisma.shopkeeperWholesalerConnection.findMany({
      where: {
        wholesalerId: business.id,
        status: "ACCEPTED",
        ...(!d.targetAllConnected && d.recipientIds?.length
          ? { shopkeeperId: { in: d.recipientIds } }
          : {}),
      },
      include: { shopkeeper: { select: { id: true, ownerProfileId: true } } },
    });

    const offer = await prisma.$transaction(async (tx) => {
      const created = await tx.productOffer.create({
        data: {
          wholesalerId: business.id,
          productId: d.productId ?? null,
          title: d.title,
          description: d.description ?? null,
          offerType: d.offerType,
          originalPrice: d.originalPrice ?? null,
          offerPrice: d.offerPrice ?? null,
          discountPercent: d.discountPercent ?? null,
          minQuantity: d.minQuantity,
          validFrom: d.validFrom ? new Date(d.validFrom) : new Date(),
          validUntil: validUntilDate,
          targetAllConnected: d.targetAllConnected,
          isActive: true,
          recipients: {
            create: connected.map((c) => ({
              shopkeeperId: c.shopkeeperId,
              responseStatus: "PENDING",
            })),
          },
        },
        include: {
          product: true,
          recipients: { include: { shopkeeper: { select: { id: true, businessName: true } } } },
        },
      });

      if (connected.length > 0) {
        await createBulkNotifications(
          connected.map((c) => ({
            recipientProfileId: c.shopkeeper.ownerProfileId,
            type: "OFFER",
            title: `Promotional Offer: ${created.title}`,
            message: `${business.businessName} sent you a ${created.offerType.toLowerCase()} offer valid until ${validUntilDate.toLocaleDateString("en-IN")}.`,
            linkUrl: "/shopkeeper/offers",
            relatedEntityType: "ProductOffer",
            relatedEntityId: created.id,
          })),
          tx
        );
      }

      return created;
    });

    return NextResponse.json(serializeDecimals({ offer }), { status: 201 });
  } catch (error) {
    console.error("Create offer error:", error);
    return NextResponse.json({ error: "Failed to publish offer" }, { status: 500 });
  }
}
