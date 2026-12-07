import { NextRequest, NextResponse } from "next/server";
import type { OrderStatus } from "@prisma/client";
import { requireApiSession } from "@/lib/auth";
import { ORDER_SELECT_FULL } from "@/lib/business-ops";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";

export async function GET(req: NextRequest) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const statusParam = req.nextUrl.searchParams.get("status")?.trim();
  const statusFilter =
    statusParam && statusParam !== "ALL"
      ? (statusParam as OrderStatus)
      : undefined;

  const orders = await prisma.order.findMany({
    where: {
      wholesalerId: auth.ctx.business!.id,
      ...(statusFilter ? { status: statusFilter } : {}),
    },
    include: ORDER_SELECT_FULL,
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(serializeDecimals({ orders }));
}
