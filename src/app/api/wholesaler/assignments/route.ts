import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";
import { assignmentSchema, parseBody } from "@/lib/validators";

export async function GET() {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const assignments = await prisma.shopAssignment.findMany({
    where: { wholesalerId: auth.ctx.business!.id },
    include: {
      salesRep: { select: { id: true, fullName: true, territory: true, phone: true } },
      shopkeeper: { select: { id: true, businessName: true, city: true, phone: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(serializeDecimals({ assignments }));
}

export async function POST(req: NextRequest) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  try {
    const body = await req.json();
    const parsed = parseBody(assignmentSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const d = parsed.data;
    const [rep, conn] = await Promise.all([
      prisma.salesRepresentative.findFirst({
        where: { id: d.salesRepId, wholesalerId: business.id },
      }),
      prisma.shopkeeperWholesalerConnection.findUnique({
        where: {
          wholesalerId_shopkeeperId: {
            wholesalerId: business.id,
            shopkeeperId: d.shopkeeperId,
          },
        },
      }),
    ]);

    if (!rep) {
      return NextResponse.json({ error: "Sales representative not found" }, { status: 404 });
    }
    if (!conn || conn.status !== "ACCEPTED") {
      return NextResponse.json(
        { error: "Shopkeeper must have an accepted connection" },
        { status: 400 }
      );
    }

    const assignment = await prisma.shopAssignment.upsert({
      where: {
        salesRepId_shopkeeperId: {
          salesRepId: d.salesRepId,
          shopkeeperId: d.shopkeeperId,
        },
      },
      update: {
        visitDay: d.visitDay ?? null,
        notes: d.notes ?? null,
        isActive: true,
      },
      create: {
        wholesalerId: business.id,
        salesRepId: d.salesRepId,
        shopkeeperId: d.shopkeeperId,
        visitDay: d.visitDay ?? null,
        notes: d.notes ?? null,
      },
      include: {
        salesRep: true,
        shopkeeper: true,
      },
    });

    return NextResponse.json(serializeDecimals({ assignment }), { status: 201 });
  } catch (error) {
    console.error("Assignment error:", error);
    return NextResponse.json({ error: "Failed to assign shopkeeper" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Assignment ID is required" }, { status: 400 });
  }

  await prisma.shopAssignment.deleteMany({
    where: { id, wholesalerId: auth.ctx.business!.id },
  });
  return NextResponse.json({ ok: true });
}
