import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma, withRls } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";

export async function GET(req: NextRequest) {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  const wholesalerId = req.nextUrl.searchParams.get("wholesalerId")?.trim() || "";
  const categoryId = req.nextUrl.searchParams.get("categoryId")?.trim() || "";
  const q = req.nextUrl.searchParams.get("q")?.trim() || "";
  const barcode = req.nextUrl.searchParams.get("barcode")?.trim() || "";
  const newArrivals = req.nextUrl.searchParams.get("newArrivals") === "true";

  const connections = await prisma.shopkeeperWholesalerConnection.findMany({
    where: { shopkeeperId: business.id, status: "ACCEPTED" },
    include: {
      wholesaler: {
        select: { id: true, businessName: true, city: true, state: true },
      },
    },
  });

  const acceptedIds = connections.map((c) => c.wholesalerId);

  if (wholesalerId && !acceptedIds.includes(wholesalerId)) {
    return NextResponse.json(
      { error: "You are not authorized to access this wholesaler's private catalogue" },
      { status: 403 }
    );
  }

  const targetWholesalerIds = wholesalerId ? [wholesalerId] : acceptedIds;
  if (targetWholesalerIds.length === 0) {
    return NextResponse.json({ products: [], connectedWholesalers: [] });
  }

  const products = await withRls(
    {
      profileId: auth.ctx.profile.id,
      businessId: business.id,
      role: "SHOPKEEPER",
    },
    async (tx) =>
      tx.product.findMany({
        where: {
          wholesalerId: { in: targetWholesalerIds },
          isActive: true,
          ...(categoryId ? { categoryId } : {}),
          ...(newArrivals ? { isNewArrival: true } : {}),
          ...(q
            ? {
                OR: [
                  { name: { contains: q, mode: "insensitive" } },
                  { brand: { contains: q, mode: "insensitive" } },
                  { description: { contains: q, mode: "insensitive" } },
                  { barcode: { contains: q, mode: "insensitive" } },
                  { sku: { contains: q, mode: "insensitive" } },
                ],
              }
            : {}),
          ...(barcode ? { barcode: { equals: barcode, mode: "insensitive" } } : {}),
        },
        include: {
          category: { select: { id: true, name: true, slug: true } },
          wholesaler: {
            select: { id: true, businessName: true, city: true, state: true },
          },
          inventory: {
            select: { quantityAvailable: true, isAvailable: true, lowStockThreshold: true },
          },
        },
        orderBy: [{ isNewArrival: "desc" }, { createdAt: "desc" }],
      })
  );

  return NextResponse.json(
    serializeDecimals({
      products,
      connectedWholesalers: connections.map((c) => c.wholesaler),
    })
  );
}
