import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";

export async function GET() {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const wholesalerId = auth.ctx.business!.id;
  const [orders, products, khata] = await Promise.all([
    prisma.order.findMany({
      where: { wholesalerId },
      include: {
        shopkeeper: { select: { id: true, businessName: true, city: true } },
        items: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.product.findMany({
      where: { wholesalerId, isActive: true },
      include: { inventory: true, category: { select: { name: true } } },
    }),
    prisma.khataAccount.findMany({
      where: { wholesalerId },
      include: { shopkeeper: { select: { businessName: true } } },
    }),
  ]);

  // Daily / timeline series
  const dailyMap = new Map<string, { date: string; revenue: number; orders: number }>();
  const statusMap = new Map<string, number>();
  const sourceMap = new Map<string, { source: string; orders: number; value: number }>();
  const shopMap = new Map<string, { name: string; city: string; orders: number; revenue: number }>();
  const productMap = new Map<string, { name: string; qty: number; revenue: number }>();

  for (const o of orders) {
    statusMap.set(o.status, (statusMap.get(o.status) ?? 0) + 1);
    const amt = Number(o.totalAmount);

    if (o.status !== "REJECTED" && o.status !== "CANCELLED") {
      const dateKey = o.createdAt.toISOString().slice(0, 10);
      const dayEntry = dailyMap.get(dateKey) ?? { date: dateKey, revenue: 0, orders: 0 };
      dayEntry.revenue += amt;
      dayEntry.orders += 1;
      dailyMap.set(dateKey, dayEntry);

      const srcEntry = sourceMap.get(o.source) ?? { source: o.source, orders: 0, value: 0 };
      srcEntry.orders += 1;
      srcEntry.value += amt;
      sourceMap.set(o.source, srcEntry);

      const shEntry = shopMap.get(o.shopkeeperId) ?? {
        name: o.shopkeeper.businessName,
        city: o.shopkeeper.city,
        orders: 0,
        revenue: 0,
      };
      shEntry.orders += 1;
      shEntry.revenue += amt;
      shopMap.set(o.shopkeeperId, shEntry);

      for (const it of o.items) {
        const pEntry = productMap.get(it.productName) ?? {
          name: it.productName,
          qty: 0,
          revenue: 0,
        };
        pEntry.qty += it.quantity;
        pEntry.revenue += Number(it.lineTotal);
        productMap.set(it.productName, pEntry);
      }
    }
  }

  const inventoryValue = products.reduce(
    (sum, p) => sum + Number(p.sellingPrice) * (p.inventory?.quantityAvailable ?? 0),
    0
  );

  const outstandingCredit = khata.reduce(
    (sum, k) => sum + Number(k.outstandingBalance),
    0
  );

  return NextResponse.json(
    serializeDecimals({
      salesTrend: Array.from(dailyMap.values()),
      statusBreakdown: Array.from(statusMap.entries()).map(([status, count]) => ({
        status,
        count,
      })),
      sourceBreakdown: Array.from(sourceMap.values()),
      topShopkeepers: Array.from(shopMap.values())
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 8),
      topProducts: Array.from(productMap.values())
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 8),
      inventoryValue,
      outstandingCredit,
      totalProducts: products.length,
    })
  );
}
