import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { ORDER_SELECT_FULL, sanitizeOrderForRole } from "@/lib/business-ops";
import { prisma, withRls } from "@/lib/db";
import { computeSmartRestockPredictions } from "@/lib/services/ai-assist.service";
import { serializeDecimals } from "@/lib/utils";

export async function GET() {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  const data = await withRls(
    {
      profileId: auth.ctx.profile.id,
      businessId: business.id,
      role: "SHOPKEEPER",
    },
    async (tx) => {
      const connections = await tx.shopkeeperWholesalerConnection.findMany({
        where: { shopkeeperId: business.id, status: "ACCEPTED" },
        select: { wholesalerId: true },
      });
      const connectedWholesalerIds = connections.map((c) => c.wholesalerId);

      const [
        totalOrders,
        pendingOrders,
        inTransitOrders,
        newArrivalsCount,
        pendingOffersCount,
        openRestockCount,
        khataAgg,
        spendAgg,
        recentOrders,
        latestArrivals,
        activeOffers,
        orderHistorySamples,
        openReturnsCount,
      ] = await Promise.all([
        tx.order.count({ where: { shopkeeperId: business.id } }),
        tx.order.count({
          where: { shopkeeperId: business.id, status: { in: ["PENDING", "ACCEPTED", "PROCESSING"] } },
        }),
        tx.order.count({
          where: { shopkeeperId: business.id, status: "DISPATCHED" },
        }),
        tx.product.count({
          where: {
            wholesalerId: { in: connectedWholesalerIds },
            isNewArrival: true,
            isActive: true,
          },
        }),
        tx.offerRecipient.count({
          where: {
            shopkeeperId: business.id,
            responseStatus: "PENDING",
            offer: { isActive: true, validUntil: { gte: new Date() } },
          },
        }),
        tx.restockRequest.count({
          where: {
            shopkeeperId: business.id,
            status: { in: ["PENDING", "QUOTED"] },
          },
        }),
        tx.khataAccount.aggregate({
          where: { shopkeeperId: business.id },
          _sum: { outstandingBalance: true, totalPaid: true },
        }),
        tx.order.aggregate({
          where: {
            shopkeeperId: business.id,
            status: { notIn: ["REJECTED", "CANCELLED"] },
          },
          _sum: { totalAmount: true },
        }),
        tx.order.findMany({
          where: { shopkeeperId: business.id },
          include: ORDER_SELECT_FULL,
          orderBy: { createdAt: "desc" },
          take: 5,
        }),
        tx.product.findMany({
          where: {
            wholesalerId: { in: connectedWholesalerIds },
            isNewArrival: true,
            isActive: true,
          },
          include: {
            wholesaler: { select: { id: true, businessName: true, city: true } },
            inventory: { select: { quantityAvailable: true, isAvailable: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 4,
        }),
        tx.offerRecipient.findMany({
          where: {
            shopkeeperId: business.id,
            responseStatus: "PENDING",
            offer: { isActive: true, validUntil: { gte: new Date() } },
          },
          include: {
            offer: {
              include: {
                wholesaler: { select: { id: true, businessName: true } },
                product: { select: { id: true, name: true, unit: true, imageUrl: true } },
              },
            },
          },
          orderBy: { createdAt: "desc" },
          take: 4,
        }),
        tx.orderItem.findMany({
          where: {
            productId: { not: null },
            order: {
              shopkeeperId: business.id,
              status: { notIn: ["REJECTED", "CANCELLED"] },
            },
          },
          select: {
            productId: true,
            productName: true,
            quantity: true,
            order: { select: { createdAt: true } },
          },
          orderBy: { order: { createdAt: "desc" } },
          take: 150,
        }),
        tx.returnRequest.count({
          where: { shopkeeperId: business.id, status: "PENDING" },
        }),
      ]);

      const smartRestocks = computeSmartRestockPredictions(
        orderHistorySamples.map((s) => ({
          productId: s.productId,
          productName: s.productName,
          quantity: s.quantity,
          createdAt: s.order.createdAt,
        }))
      );

      return {
        business,
        kpis: {
          connectedWholesalers: connectedWholesalerIds.length,
          totalOrders,
          pendingOrders,
          inTransitOrders,
          newArrivalsCount,
          pendingOffersCount,
          openRestockCount,
          openReturnsCount,
          totalSpend: Number(spendAgg._sum.totalAmount ?? 0),
          outstandingPayable: Number(khataAgg._sum.outstandingBalance ?? 0),
          totalPaid: Number(khataAgg._sum.totalPaid ?? 0),
        },
        recentOrders: recentOrders.map((o) => sanitizeOrderForRole(o, "SHOPKEEPER")),
        latestArrivals,
        activeOffers,
        smartRestocks,
      };
    }
  );

  const unreadNotifications = await prisma.notification.count({
    where: { recipientProfileId: auth.ctx.profile.id, isRead: false },
  });

  return NextResponse.json(serializeDecimals({ ...data, unreadNotifications }));
}
