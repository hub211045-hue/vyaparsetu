import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { withRls } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";

export async function GET() {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  const returns = await withRls(
    {
      profileId: auth.ctx.profile.id,
      businessId: business.id,
      role: "WHOLESALER",
    },
    (tx) =>
      tx.returnRequest.findMany({
        where: { wholesalerId: business.id },
        include: {
          order: { select: { id: true, orderNumber: true, totalAmount: true } },
          shopkeeper: { select: { id: true, businessName: true, city: true, phone: true } },
        },
        orderBy: { createdAt: "desc" },
      })
  );

  return NextResponse.json(serializeDecimals({ returns }));
}
