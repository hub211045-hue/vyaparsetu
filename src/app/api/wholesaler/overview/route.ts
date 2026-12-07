import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma, withRls } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";

export async function GET() {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const data = await withRls(
    {
      profileId: auth.ctx.profile.id,
      businessId: business.id,
      role: "WHOLESALER",
    },
    async (tx) => {
      const [
        connectedShopkeepers,
        pendingConnections,
        totalProducts,
        pendingOrders,
        acceptedOrders,
        dispatchedOrders,
        todaysOrders,
        pendingRestockRequests,
        activeOffers,
        salesAgg,
        deliveredAgg,
        khataAgg,
        inventoryItems,
        recentOrders,
        recentVisits,
        topItems,
      ] = await Promise.all([
        tx.shopkeeperWholesalerConnection.count({
          where: { wholesalerId: business.id, status: "ACCEPTED" },
        }),
        tx.shopkeeperWholesalerConnection.count({
          where: { wholesalerId: business.id, status: "PENDING" },
        }),
        tx.product.count({ where: { wholesalerId: business.id, isActive: true } }),
        tx.order.count({ where: { wholesalerId: business.id, status: "PENDING" } }),
        tx.order.count({
          where: {
            wholesalerId: business.id,
            status: { in: ["ACCEPTED", "PROCESSING"] },
          },
        }),
        tx.order.count({ where: { wholesalerId: business.id, status: "DISPATCHED" } }),
        tx.order.count({
          where: { wholesalerId: business.id, createdAt: { gte: startOfToday } },
        }),
        tx.restockRequest.count({
          where: { wholesalerId: business.id, status: "PENDING" },
        }),
        tx.productOffer.count({
          where: {
            wholesalerId: business.id,
            isActive: true,
            validUntil: { gte: new Date() },
          },
        }),
        tx.order.aggregate({
          where: {
            wholesalerId: business.id,
            status: { notIn: ["REJECTED", "CANCELLED"] },
          },
          _sum: { totalAmount: true },
          _count: { id: true },
        }),
        tx.order.aggregate({
          where: { wholesalerId: business.id, status: "DELIVERED" },
          _sum: { totalAmount: true },
        }),
        tx.khataAccount.aggregate({
          where: { wholesalerId: business.id },
          _sum: { outstandingBalance: true },
        }),
        tx.inventory.findMany({
          where: { wholesalerId: business.id },
          include: { product: { select: { id: true, name: true, unit: true, isActive: true } } },
        }),
        tx.order.findMany({
          where: { wholesalerId: business.id },
          include: {
            shopkeeper: { select: { id: true, businessName: true, city: true } },
            _count: { select: { items: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 6,
        }),
        tx.shopVisit.findMany({
          where: { wholesalerId: business.id },
          include: {
            salesRep: { select: { fullName: true } },
            shopkeeper: { select: { businessName: true, city: true } },
          },
          orderBy: { visitDate: "desc" },
          take: 5,
        }),
        tx.orderItem.groupBy({
          by: ["productName"],
          where: {
            order: {
              wholesalerId: business.id,
              status: { notIn: ["REJECTED", "CANCELLED"] },
            },
          },
          _sum: { quantity: true, lineTotal: true },
          orderBy: { _sum: { lineTotal: "desc" } },
          take: 5,
        }),
      ]);

      const lowStockProducts = inventoryItems
        .filter((i) => i.product.isActive && i.quantityAvailable <= i.lowStockThreshold)
        .map((i) => ({
          productId: i.product.id,
          name: i.product.name,
          unit: i.product.unit,
          quantityAvailable: i.quantityAvailable,
          lowStockThreshold: i.lowStockThreshold,
        }));

      return {
        business,
        kpis: {
          connectedShopkeepers,
          pendingConnections,
          totalProducts,
          lowStockCount: lowStockProducts.length,
          pendingOrders,
          acceptedOrders,
          dispatchedOrders,
          todaysOrders,
          totalOrders: salesAgg._count.id,
          totalSales: Number(salesAgg._sum.totalAmount ?? 0),
          deliveredRevenue: Number(deliveredAgg._sum.totalAmount ?? 0),
          outstandingCredit: Number(khataAgg._sum.outstandingBalance ?? 0),
          pendingRestockRequests,
          activeOffers,
        },
        lowStockProducts,
        recentOrders,
        recentVisits,
        topProducts: topItems.map((t) => ({
          productName: t.productName,
          quantity: t._sum.quantity ?? 0,
          revenue: Number(t._sum.lineTotal ?? 0),
        })),
      };
    }
  );

  // Sync unread count directly
  const unreadNotifications = await prisma.notification.count({
    where: { recipientProfileId: auth.ctx.profile.id, isRead: false },
  });

  return NextResponse.json(serializeDecimals({ ...data, unreadNotifications }));
}
