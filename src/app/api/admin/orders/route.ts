import { NextRequest, NextResponse } from "next/server";
import type { OrderStatus } from "@prisma/client";
import { requireApiSession } from "@/lib/auth";
import { ORDER_SELECT_FULL, sanitizeOrderForRole } from "@/lib/business-ops";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";

export async function GET(req: NextRequest) {
  const auth = await requireApiSession(["ADMIN"]);
  if (!auth.ok) return auth.response;

  const statusParam = req.nextUrl.searchParams.get("status")?.trim();
  const statusFilter =
    statusParam && statusParam !== "ALL"
      ? (statusParam as OrderStatus)
      : undefined;

  const [orders, statusAgg] = await Promise.all([
    prisma.order.findMany({
      where: statusFilter ? { status: statusFilter } : undefined,
      include: ORDER_SELECT_FULL,
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.order.groupBy({
      by: ["status"],
      _count: { id: true },
      _sum: { totalAmount: true },
    }),
  ]);

  return NextResponse.json(
    serializeDecimals({
      orders: orders.map((o) => sanitizeOrderForRole(o, "ADMIN")),
      statusAgg,
    })
  );
}
