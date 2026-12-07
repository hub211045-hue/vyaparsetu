import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { createOrderWorkflow } from "@/lib/business-ops";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";
import { parseBody, visitSchema } from "@/lib/validators";

export async function GET() {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const visits = await prisma.shopVisit.findMany({
    where: { wholesalerId: auth.ctx.business!.id },
    include: {
      salesRep: { select: { id: true, fullName: true, phone: true, territory: true } },
      shopkeeper: { select: { id: true, businessName: true, city: true, phone: true } },
    },
    orderBy: { visitDate: "desc" },
  });

  return NextResponse.json(serializeDecimals({ visits }));
}

export async function POST(req: NextRequest) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  try {
    const body = await req.json();
    const parsed = parseBody(visitSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const d = parsed.data;
    const rep = await prisma.salesRepresentative.findFirst({
      where: { id: d.salesRepId, wholesalerId: business.id },
    });
    if (!rep) {
      return NextResponse.json({ error: "Sales representative not found" }, { status: 404 });
    }

    let collectedOrder = null;
    if (d.collectOrderItems && d.collectOrderItems.length > 0) {
      collectedOrder = await createOrderWorkflow({
        wholesalerId: business.id,
        shopkeeperId: d.shopkeeperId,
        actorProfileId: auth.ctx.profile.id,
        salesRepId: rep.id,
        source: "SALES_REP",
        paymentMethod: d.paymentMethod,
        notes: d.notes || `Collected by ${rep.fullName} during visit: ${d.purpose}`,
        items: d.collectOrderItems.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          bypassMoq: true,
        })),
      });
    }

    const visit = await prisma.shopVisit.create({
      data: {
        wholesalerId: business.id,
        salesRepId: rep.id,
        shopkeeperId: d.shopkeeperId,
        visitDate: d.visitDate ? new Date(d.visitDate) : new Date(),
        status: d.status,
        purpose: d.purpose,
        notes: d.notes ?? null,
        followUpDate: d.followUpDate ? new Date(d.followUpDate) : null,
        collectedOrderId: collectedOrder?.id ?? null,
      },
      include: {
        salesRep: { select: { id: true, fullName: true, territory: true } },
        shopkeeper: { select: { id: true, businessName: true, city: true } },
      },
    });

    return NextResponse.json(
      serializeDecimals({ visit, order: collectedOrder }),
      { status: 201 }
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Failed to log shop visit";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
