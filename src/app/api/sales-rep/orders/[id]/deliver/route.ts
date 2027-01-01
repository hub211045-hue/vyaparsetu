import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { sanitizeOrderForRole, transitionOrderStatus } from "@/lib/business-ops";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["SALES_REP"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const wholesaler = auth.ctx.business!;
  const rep = auth.ctx.salesRep!;

  try {
    const body = await req.json();
    const deliveryOtp = String(body?.deliveryOtp ?? "").trim();
    const deliveryNote =
      typeof body?.deliveryNote === "string"
        ? body.deliveryNote.trim().slice(0, 400)
        : undefined;

    const existing = await prisma.order.findFirst({
      where: { id, wholesalerId: wholesaler.id },
      select: { id: true, shopkeeperId: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const order = await transitionOrderStatus({
      orderId: existing.id,
      nextStatus: "DELIVERED",
      expectedCurrentStatuses: ["DISPATCHED"],
      deliveryOtp,
      deliveryNote: deliveryNote || `Delivered & verified on-site by ${rep.fullName}`,
      actorProfileId: auth.ctx.profile.id,
    });

    return NextResponse.json(
      serializeDecimals({ order: sanitizeOrderForRole(order, "SALES_REP") })
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Delivery verification failed";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
