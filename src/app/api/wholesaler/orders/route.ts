import { NextRequest, NextResponse } from "next/server";
import type { OrderStatus } from "@prisma/client";
import { requireApiSession } from "@/lib/auth";
import { ORDER_SELECT_FULL, sanitizeOrderForRole } from "@/lib/business-ops";
import { withRls } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";

export async function GET(req: NextRequest) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const statusParam = req.nextUrl.searchParams.get("status")?.trim();
  const statusFilter =
    statusParam && statusParam !== "ALL"
      ? (statusParam as OrderStatus)
      : undefined;

  const business = auth.ctx.business!;
  const orders = await withRls(
    {
      profileId: auth.ctx.profile.id,
      businessId: business.id,
      role: "WHOLESALER",
    },
    (tx) =>
      tx.order.findMany({
        where: {
          wholesalerId: business.id,
          ...(statusFilter ? { status: statusFilter } : {}),
        },
        include: ORDER_SELECT_FULL,
        orderBy: { createdAt: "desc" },
      })
  );

  return NextResponse.json(
    serializeDecimals({
      orders: orders.map((o) => sanitizeOrderForRole(o, "WHOLESALER")),
    })
  );
}
