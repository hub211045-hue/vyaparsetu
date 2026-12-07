import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";

export async function GET() {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const requests = await prisma.restockRequest.findMany({
    where: { wholesalerId: auth.ctx.business!.id },
    include: {
      shopkeeper: {
        select: { id: true, businessName: true, city: true, state: true, phone: true },
      },
      product: {
        select: { id: true, name: true, brand: true, unit: true, sellingPrice: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(serializeDecimals({ requests }));
}
