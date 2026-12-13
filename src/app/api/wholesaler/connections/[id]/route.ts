import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { serializeDecimals } from "@/lib/utils";
import { connectionActionSchema, parseBody } from "@/lib/validators";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const business = auth.ctx.business!;
  const existing = await prisma.shopkeeperWholesalerConnection.findFirst({
    where: { id, wholesalerId: business.id },
    include: { shopkeeper: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Connection not found" }, { status: 404 });
  }

  try {
    const body = await req.json();
    const parsed = parseBody(connectionActionSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const nextStatus = parsed.data.status;
    if (nextStatus === "PENDING") {
      return NextResponse.json(
        { error: "Cannot revert a connection back to pending" },
        { status: 400 }
      );
    }
    if (
      nextStatus === "ACCEPTED" &&
      existing.initiatedBy === "WHOLESALER" &&
      (existing.status === "PENDING" || existing.status === "REJECTED")
    ) {
      return NextResponse.json(
        { error: "Shopkeeper must accept this wholesaler invitation" },
        { status: 403 }
      );
    }
    if (nextStatus === "REJECTED" && existing.status !== "PENDING") {
      return NextResponse.json(
        { error: "Only pending requests can be rejected" },
        { status: 400 }
      );
    }

    const connection = await prisma.shopkeeperWholesalerConnection.update({
      where: { id },
      data: {
        status: nextStatus,
        notes: parsed.data.notes ?? existing.notes,
        acceptedAt: nextStatus === "ACCEPTED" ? new Date() : existing.acceptedAt,
      },
      include: { shopkeeper: true },
    });

    await createNotification({
      recipientProfileId: existing.shopkeeper.ownerProfileId,
      type:
        parsed.data.status === "ACCEPTED"
          ? "CONNECTION_ACCEPTED"
          : "SYSTEM",
      title:
        parsed.data.status === "ACCEPTED"
          ? `Connected with ${business.businessName}`
          : `Connection Update from ${business.businessName}`,
      message:
        parsed.data.status === "ACCEPTED"
          ? `${business.businessName} approved your connection. You can now view wholesale pricing and order.`
          : `Your connection status is now ${parsed.data.status}.`,
      linkUrl: "/shopkeeper/wholesalers",
      relatedEntityType: "Connection",
      relatedEntityId: connection.id,
    });

    return NextResponse.json(serializeDecimals({ connection }));
  } catch (error) {
    console.error("Update connection error:", error);
    return NextResponse.json({ error: "Failed to update connection" }, { status: 500 });
  }
}
