import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { ORDER_SELECT_FULL } from "@/lib/business-ops";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";

export async function GET() {
  const auth = await requireApiSession(["ADMIN"]);
  if (!auth.ok) return auth.response;

  const [
    totalUsers,
    totalWholesalers,
    totalShopkeepers,
    pendingVerifications,
    totalProducts,
    totalCategories,
    totalOrders,
    openComplaints,
    gmvAgg,
    recentOrders,
    pendingBusinesses,
    unreadNotifications,
  ] = await Promise.all([
    prisma.profile.count(),
    prisma.business.count({ where: { type: "WHOLESALER" } }),
    prisma.business.count({ where: { type: "SHOPKEEPER" } }),
    prisma.business.count({ where: { verificationStatus: "PENDING" } }),
    prisma.product.count(),
    prisma.productCategory.count(),
    prisma.order.count(),
    prisma.complaint.count({ where: { status: { in: ["OPEN", "IN_REVIEW"] } } }),
    prisma.order.aggregate({
      where: { status: { notIn: ["REJECTED", "CANCELLED"] } },
      _sum: { totalAmount: true },
    }),
    prisma.order.findMany({
      include: ORDER_SELECT_FULL,
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    prisma.business.findMany({
      where: { verificationStatus: "PENDING" },
      include: {
        ownerProfile: { select: { id: true, fullName: true, email: true, phone: true } },
      },
      orderBy: { createdAt: "asc" },
      take: 6,
    }),
    prisma.notification.count({
      where: { recipientProfileId: auth.ctx.profile.id, isRead: false },
    }),
  ]);

  return NextResponse.json(
    serializeDecimals({
      kpis: {
        totalUsers,
        totalWholesalers,
        totalShopkeepers,
        pendingVerifications,
        totalProducts,
        totalCategories,
        totalOrders,
        openComplaints,
        grossTradeVolume: Number(gmvAgg._sum.totalAmount ?? 0),
      },
      recentOrders,
      pendingBusinesses,
      unreadNotifications,
    })
  );
}
