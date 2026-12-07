import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";

export async function GET() {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  const recipients = await prisma.offerRecipient.findMany({
    where: {
      shopkeeperId: business.id,
      offer: {
        isActive: true,
        wholesaler: {
          wholesalerConns: {
            some: { shopkeeperId: business.id, status: "ACCEPTED" },
          },
        },
      },
    },
    include: {
      offer: {
        include: {
          wholesaler: {
            select: { id: true, businessName: true, city: true, state: true },
          },
          product: {
            include: {
              inventory: { select: { quantityAvailable: true, isAvailable: true } },
            },
          },
        },
      },
    },
    orderBy: [{ responseStatus: "asc" }, { createdAt: "desc" }],
  });

  return NextResponse.json(serializeDecimals({ offers: recipients }));
}
