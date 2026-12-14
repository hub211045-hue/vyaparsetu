import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  evaluateDeliveryServiceability,
  INDIAN_PINCODE_REGEX,
  sanitizePincodeInput,
} from "@/lib/location-utils";
import { createNotification } from "@/lib/notifications";
import { resolveCoordinatesFromLocation } from "@/lib/services/location.service";
import { serializeDecimals } from "@/lib/utils";
import { connectionRequestSchema, parseBody } from "@/lib/validators";

export async function GET(req: NextRequest) {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  const queryPincode = sanitizePincodeInput(
    req.nextUrl.searchParams.get("pincode") || ""
  );
  const queryCity = req.nextUrl.searchParams.get("city")?.trim() || null;
  const latParam = req.nextUrl.searchParams.get("lat");
  const lngParam = req.nextUrl.searchParams.get("lng");
  const parsedLat = latParam !== null && latParam !== "" ? Number(latParam) : null;
  const parsedLng = lngParam !== null && lngParam !== "" ? Number(lngParam) : null;

  let targetLat =
    parsedLat !== null && Number.isFinite(parsedLat) ? parsedLat : business.latitude;
  let targetLng =
    parsedLng !== null && Number.isFinite(parsedLng) ? parsedLng : business.longitude;

  const activePin = INDIAN_PINCODE_REGEX.test(queryPincode)
    ? queryPincode
    : business.pincode;
  const activeCity = queryCity || (activePin !== business.pincode ? null : business.city);

  if (
    activePin !== business.pincode &&
    (parsedLat === null || parsedLng === null)
  ) {
    const coords = await resolveCoordinatesFromLocation({
      pincode: activePin,
      city: activeCity,
    });
    if (coords) {
      targetLat = coords.latitude;
      targetLng = coords.longitude;
    }
  }

  const targetLocation = {
    address: business.address,
    locality: business.locality,
    city: activeCity || business.city,
    state: business.state,
    pincode: activePin,
    latitude: targetLat,
    longitude: targetLng,
  };

  const [connections, allWholesalers] = await Promise.all([
    prisma.shopkeeperWholesalerConnection.findMany({
      where: { shopkeeperId: business.id },
      include: {
        wholesaler: {
          include: {
            _count: { select: { products: true } },
            reviewsReceived: { select: { rating: true } },
          },
        },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    }),
    prisma.business.findMany({
      where: {
        type: "WHOLESALER",
        isActive: true,
        verificationStatus: "VERIFIED",
      },
      include: {
        _count: { select: { products: true } },
        reviewsReceived: { select: { rating: true } },
      },
      orderBy: { businessName: "asc" },
    }),
  ]);

  const enrichedConnections = connections.map((c) => ({
    ...c,
    serviceability: evaluateDeliveryServiceability(c.wholesaler, targetLocation),
  }));

  const connectedIds = new Set(connections.map((c) => c.wholesalerId));
  const discoverableWholesalers = allWholesalers
    .filter((w) => !connectedIds.has(w.id))
    .map((w) => ({
      ...w,
      serviceability: evaluateDeliveryServiceability(w, targetLocation),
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
      shopkeeperLocation: {
        address: business.address,
        locality: business.locality,
        city: business.city,
        state: business.state,
        pincode: business.pincode,
        latitude: business.latitude,
        longitude: business.longitude,
      },
      connections: enrichedConnections,
      discoverableWholesalers,
    })
  );
}

export async function POST(req: NextRequest) {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  try {
    const body = await req.json();
    const parsed = parseBody(connectionRequestSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const wholesaler = await prisma.business.findUnique({
      where: { id: parsed.data.targetBusinessId },
    });
    if (!wholesaler || wholesaler.type !== "WHOLESALER" || !wholesaler.isActive) {
      return NextResponse.json({ error: "Wholesaler not found" }, { status: 404 });
    }

    const existing = await prisma.shopkeeperWholesalerConnection.findUnique({
      where: {
        wholesalerId_shopkeeperId: {
          wholesalerId: wholesaler.id,
          shopkeeperId: business.id,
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
        wholesalerId: wholesaler.id,
        shopkeeperId: business.id,
        status: "PENDING",
        initiatedBy: "SHOPKEEPER",
        notes: parsed.data.notes ?? null,
      },
      include: { wholesaler: true },
    });

    await createNotification({
      recipientProfileId: wholesaler.ownerProfileId,
      type: "CONNECTION_REQUEST",
      title: `New Shopkeeper Request: ${business.businessName}`,
      message: `${business.businessName} (${business.city}) requested access to your wholesale catalogue.`,
      linkUrl: "/wholesaler/shopkeepers",
      relatedEntityType: "Connection",
      relatedEntityId: connection.id,
    });

    return NextResponse.json(serializeDecimals({ connection }), { status: 201 });
  } catch (error) {
    console.error("Request connection error:", error);
    return NextResponse.json({ error: "Failed to request connection" }, { status: 500 });
  }
}

const shopActionSchema = z.object({
  connectionId: z.string().trim().min(1),
  status: z.enum(["ACCEPTED", "REJECTED"]),
});

export async function PATCH(req: NextRequest) {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  try {
    const body = await req.json();
    const parsed = parseBody(shopActionSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const conn = await prisma.shopkeeperWholesalerConnection.findFirst({
      where: { id: parsed.data.connectionId, shopkeeperId: business.id },
      include: { wholesaler: true },
    });
    if (!conn) {
      return NextResponse.json({ error: "Connection not found" }, { status: 404 });
    }
    if (conn.initiatedBy !== "WHOLESALER" || conn.status !== "PENDING") {
      return NextResponse.json(
        { error: "Only pending wholesaler-initiated invites can be accepted or rejected" },
        { status: 403 }
      );
    }

    const updatedCount = await prisma.shopkeeperWholesalerConnection.updateMany({
      where: {
        id: conn.id,
        shopkeeperId: business.id,
        initiatedBy: "WHOLESALER",
        status: "PENDING",
      },
      data: {
        status: parsed.data.status,
        acceptedAt: parsed.data.status === "ACCEPTED" ? new Date() : null,
      },
    });
    if (updatedCount.count === 0) {
      return NextResponse.json(
        { error: "Invitation status has already changed" },
        { status: 409 }
      );
    }

    const connection = await prisma.shopkeeperWholesalerConnection.findUnique({
      where: { id: conn.id },
    });

    await createNotification({
      recipientProfileId: conn.wholesaler.ownerProfileId,
      type:
        parsed.data.status === "ACCEPTED"
          ? "CONNECTION_ACCEPTED"
          : "SYSTEM",
      title: `Invite ${parsed.data.status} by ${business.businessName}`,
      message: `${business.businessName} ${parsed.data.status.toLowerCase()} your wholesaler invite.`,
      linkUrl: "/wholesaler/shopkeepers",
    });

    return NextResponse.json(serializeDecimals({ connection }));
  } catch (error) {
    console.error("Shopkeeper patch connection error:", error);
    return NextResponse.json({ error: "Failed to update connection" }, { status: 500 });
  }
}
