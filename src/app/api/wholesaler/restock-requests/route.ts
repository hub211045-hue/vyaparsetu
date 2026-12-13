import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { withRls } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";

export async function GET() {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  const requests = await withRls(
    {
      profileId: auth.ctx.profile.id,
      businessId: business.id,
      role: "WHOLESALER",
    },
    (tx) =>
      tx.restockRequest.findMany({
        where: { wholesalerId: business.id },
        include: {
          shopkeeper: {
            select: { id: true, businessName: true, city: true, state: true, phone: true },
          },
          product: {
            select: { id: true, name: true, brand: true, unit: true, sellingPrice: true },
          },
        },
        orderBy: { createdAt: "desc" },
      })
  );

  return NextResponse.json(serializeDecimals({ requests }));
}
