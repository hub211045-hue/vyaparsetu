import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { ORDER_SELECT_FULL, sanitizeOrderForRole } from "@/lib/business-ops";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";

export async function GET() {
  const auth = await requireApiSession(["SALES_REP"]);
  if (!auth.ok) return auth.response;

  const rep = auth.ctx.salesRep!;
  const wholesaler = auth.ctx.business!;

  const [assignments, visits, dispatchedOrders, products, khataAccounts] =
    await Promise.all([
      prisma.shopAssignment.findMany({
        where: { salesRepId: rep.id, wholesalerId: wholesaler.id, isActive: true },
        include: {
          shopkeeper: {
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
              phone: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.shopVisit.findMany({
        where: { salesRepId: rep.id, wholesalerId: wholesaler.id },
        include: {
          shopkeeper: { select: { id: true, businessName: true, city: true } },
        },
        orderBy: { visitDate: "desc" },
        take: 25,
      }),
      prisma.order.findMany({
        where: {
          wholesalerId: wholesaler.id,
          status: "DISPATCHED",
        },
        include: ORDER_SELECT_FULL,
        orderBy: { dispatchedAt: "desc" },
        take: 25,
      }),
      prisma.product.findMany({
        where: { wholesalerId: wholesaler.id, isActive: true },
        include: {
          inventory: { select: { quantityAvailable: true, isAvailable: true } },
        },
        orderBy: { name: "asc" },
        take: 200,
      }),
      prisma.khataAccount.findMany({
        where: { wholesalerId: wholesaler.id },
        select: { shopkeeperId: true, outstandingBalance: true, paymentTermsDays: true },
      }),
    ]);

  const khataMap = new Map(
    khataAccounts.map((k) => [
      k.shopkeeperId,
      {
        outstandingBalance: Number(k.outstandingBalance),
        paymentTermsDays: k.paymentTermsDays,
      },
    ])
  );

  return NextResponse.json(
    serializeDecimals({
      rep,
      wholesaler: {
        id: wholesaler.id,
        businessName: wholesaler.businessName,
        city: wholesaler.city,
        state: wholesaler.state,
        upiId: wholesaler.upiId,
      },
      assignments: assignments.map((a) => ({
        ...a,
        khata: khataMap.get(a.shopkeeperId) ?? {
          outstandingBalance: 0,
          paymentTermsDays: 15,
        },
      })),
      visits,
      dispatchedOrders: dispatchedOrders.map((o) =>
        sanitizeOrderForRole(o, "SALES_REP")
      ),
      products,
    })
  );
}
