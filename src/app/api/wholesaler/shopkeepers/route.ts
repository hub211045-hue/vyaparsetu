import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { evaluateDeliveryServiceability } from "@/lib/location-utils";
import { createNotification } from "@/lib/notifications";
import { serializeDecimals } from "@/lib/utils";
import { connectionRequestSchema, parseBody } from "@/lib/validators";

export async function GET() {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  const [connections, orderStats, khataAccounts, allShopkeepers] = await Promise.all([
    prisma.shopkeeperWholesalerConnection.findMany({
      where: { wholesalerId: business.id },
      include: {
        shopkeeper: {
          include: {
            ownerProfile: {
              select: { id: true, fullName: true, email: true, phone: true },
            },
          },
        },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    }),
    prisma.order.groupBy({
      by: ["shopkeeperId"],
      where: {
        wholesalerId: business.id,
        status: { notIn: ["REJECTED", "CANCELLED"] },
      },
      _count: { id: true },
      _sum: { totalAmount: true },
    }),
    prisma.khataAccount.findMany({
      where: { wholesalerId: business.id },
      select: {
        shopkeeperId: true,
        outstandingBalance: true,
        totalBilled: true,
        totalPaid: true,
      },
    }),
    prisma.business.findMany({
      where: { type: "SHOPKEEPER", isActive: true },
      select: {
        id: true,
        businessName: true,
        address: true,
        locality: true,
        city: true,
        state: true,
        pincode: true,
        latitude: true,
        longitude: true,
        verificationStatus: true,
        phone: true,
      },
      orderBy: { businessName: "asc" },
    }),
  ]);

  const statsMap = new Map(
    orderStats.map((o) => [
      o.shopkeeperId,
      { orderCount: o._count.id, totalValue: Number(o._sum.totalAmount ?? 0) },
    ])
  );
  const khataMap = new Map(khataAccounts.map((k) => [k.shopkeeperId, k]));
  const connectedIds = new Set(connections.map((c) => c.shopkeeperId));

  const enriched = connections.map((c) => ({
    ...c,
    stats: statsMap.get(c.shopkeeperId) ?? { orderCount: 0, totalValue: 0 },
    khata: khataMap.get(c.shopkeeperId) ?? null,
    serviceability: evaluateDeliveryServiceability(business, c.shopkeeper),
  }));

  const discoverableShopkeepers = allShopkeepers
    .filter((s) => !connectedIds.has(s.id))
    .map((s) => ({
      ...s,
      serviceability: evaluateDeliveryServiceability(business, s),
    }))
    .sort((a, b) => {
      if (a.serviceability.matchTier !== b.serviceability.matchTier) {
        return a.serviceability.matchTier - b.serviceability.matchTier;
      }
      const distA = a.serviceability.distanceKm ?? Number.MAX_SAFE_INTEGER;
      const distB = b.serviceability.distanceKm ?? Number.MAX_SAFE_INTEGER;
      if (distA !== distB) return distA - distB;
      return a.businessName.localeCompare(b.businessName);
    });

  return NextResponse.json(
    serializeDecimals({
      wholesalerLocation: {
        address: business.address,
        locality: business.locality,
        city: business.city,
        state: business.state,
        pincode: business.pincode,
        latitude: business.latitude,
        longitude: business.longitude,
        deliveryRadiusKm: business.deliveryRadiusKm,
        serviceablePincodes: business.serviceablePincodes,
      },
      connections: enriched,
      discoverableShopkeepers,
    })
  );
}

export async function POST(req: NextRequest) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  try {
    const body = await req.json();
    const parsed = parseBody(connectionRequestSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const target = await prisma.business.findUnique({
      where: { id: parsed.data.targetBusinessId },
    });
    if (!target || target.type !== "SHOPKEEPER") {
      return NextResponse.json({ error: "Shopkeeper business not found" }, { status: 404 });
    }

    const existing = await prisma.shopkeeperWholesalerConnection.findUnique({
      where: {
        wholesalerId_shopkeeperId: {
          wholesalerId: business.id,
          shopkeeperId: target.id,
        },
      },
    });
    if (existing) {
      return NextResponse.json(
        { error: `Connection already exists (${existing.status})` },
        { status: 409 }
      );
    }

    const connection = await prisma.shopkeeperWholesalerConnection.create({
      data: {
        wholesalerId: business.id,
        shopkeeperId: target.id,
        status: "PENDING",
        initiatedBy: "WHOLESALER",
        notes: parsed.data.notes ?? null,
      },
      include: { shopkeeper: true },
    });

    await createNotification({
      recipientProfileId: target.ownerProfileId,
      type: "CONNECTION_REQUEST",
      title: `New Wholesaler Invite from ${business.businessName}`,
      message: `${business.businessName} (${business.city}) wants to connect on VyaparSetu.`,
      linkUrl: "/shopkeeper/wholesalers",
      relatedEntityType: "Connection",
      relatedEntityId: connection.id,
    });

    return NextResponse.json(serializeDecimals({ connection }), { status: 201 });
  } catch (error) {
    console.error("Create connection error:", error);
    return NextResponse.json({ error: "Failed to send invite" }, { status: 500 });
  }
}
