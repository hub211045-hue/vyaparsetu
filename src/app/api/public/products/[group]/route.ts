import { NextRequest, NextResponse } from "next/server";
import { getCatalogGroup } from "@/lib/catalog-groups";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ group: string }> }
) {
  const { group: groupSlug } = await context.params;
  const group = getCatalogGroup(groupSlug);

  if (!group) {
    return NextResponse.json({ error: "Product group not found" }, { status: 404 });
  }

  const rows = await prisma.product.findMany({
    where: {
      catalogGroup: groupSlug,
      isActive: true,
      wholesaler: { isActive: true },
    },
    include: {
      category: { select: { id: true, name: true, slug: true } },
      inventory: { select: { isAvailable: true, quantityAvailable: true } },
      wholesaler: {
        select: {
          id: true,
          businessName: true,
          city: true,
          state: true,
          verificationStatus: true,
        },
      },
    },
    orderBy: [{ isNewArrival: "desc" }, { brand: "asc" }, { name: "asc" }],
  });

  // Never expose private wholesaler sellingPrice on unauthenticated public routes
  const products = rows.map((p) => ({
    id: p.id,
    name: p.name,
    brand: p.brand,
    description: p.description,
    imageUrl: p.imageUrl || group.coverImage,
    mrp: p.mrp ? Number(p.mrp) : null,
    unit: p.unit,
    minOrderQty: p.minOrderQty,
    isNewArrival: p.isNewArrival,
    catalogGroup: p.catalogGroup,
    category: p.category,
    wholesaler: p.wholesaler,
    inStock: Boolean(p.inventory?.isAvailable && (p.inventory?.quantityAvailable ?? 0) > 0),
  }));

  return NextResponse.json(serializeDecimals({ group, products }));
}
