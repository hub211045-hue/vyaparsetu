import { NextResponse } from "next/server";
import { CATALOG_GROUPS } from "@/lib/catalog-groups";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";

export async function GET() {
  const [products, verifiedWholesalers, verifiedShopkeepers, totalOrders] =
    await Promise.all([
      prisma.product.findMany({
        where: { isActive: true, wholesaler: { isActive: true } },
        select: {
          id: true,
          name: true,
          brand: true,
          imageUrl: true,
          catalogGroup: true,
          unit: true,
          mrp: true,
          isNewArrival: true,
          wholesaler: {
            select: {
              id: true,
              businessName: true,
              locality: true,
              city: true,
              state: true,
              pincode: true,
              deliveryRadiusKm: true,
              serviceablePincodes: true,
            },
          },
        },
      }),
      prisma.business.count({
        where: {
          type: "WHOLESALER",
          verificationStatus: "VERIFIED",
          isActive: true,
        },
      }),
      prisma.business.count({
        where: {
          type: "SHOPKEEPER",
          verificationStatus: "VERIFIED",
          isActive: true,
        },
      }),
      prisma.order.count(),
    ]);

  const groups = CATALOG_GROUPS.map((g) => {
    const matches = products.filter((p) => p.catalogGroup === g.slug);
    const brands = Array.from(new Set(matches.map((m) => m.brand)));
    return {
      ...g,
      productCount: matches.length,
      brandCount: brands.length,
      brands,
      samples: matches.slice(0, 4).map((m) => ({
        id: m.id,
        name: m.name,
        brand: m.brand,
        imageUrl: m.imageUrl || g.coverImage,
        unit: m.unit,
        mrp: m.mrp ? Number(m.mrp) : null,
      })),
    };
  });

  return NextResponse.json(
    serializeDecimals({
      groups,
      stats: {
        verifiedWholesalers,
        verifiedShopkeepers,
        totalProducts: products.length,
        totalOrders,
      },
    })
  );
}
