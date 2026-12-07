import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";
import { parseBody, salesRepSchema } from "@/lib/validators";

export async function GET() {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const salesReps = await prisma.salesRepresentative.findMany({
    where: { wholesalerId: auth.ctx.business!.id },
    include: {
      assignments: {
        include: {
          shopkeeper: { select: { id: true, businessName: true, city: true, phone: true } },
        },
      },
      _count: { select: { visits: true, orders: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(serializeDecimals({ salesReps }));
}

export async function POST(req: NextRequest) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const parsed = parseBody(salesRepSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const d = parsed.data;
    const salesRep = await prisma.salesRepresentative.create({
      data: {
        wholesalerId: auth.ctx.business!.id,
        fullName: d.fullName,
        phone: d.phone,
        email: d.email ?? null,
        employeeCode: d.employeeCode ?? null,
        territory: d.territory ?? null,
        isActive: d.isActive,
      },
    });

    return NextResponse.json(serializeDecimals({ salesRep }), { status: 201 });
  } catch (error) {
    console.error("Create sales rep error:", error);
    return NextResponse.json({ error: "Failed to add sales representative" }, { status: 500 });
  }
}
