import React, { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCatalogGroup } from "@/lib/catalog-groups";
import { prisma } from "@/lib/db";
import { normalizeImageUrl } from "@/lib/utils";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { ProductVisual } from "@/components/ProductVisual";
import { LoadingState } from "@/components/ui";
import { ProductGroupInteractiveGrid } from "@/components/ProductGroupInteractiveGrid";
import type { DrawerProductItem } from "@/components/ProductQuickDrawer";

async function GroupBrandsContent({
  params,
}: {
  params: Promise<{ group: string }>;
}) {
  const { group: groupSlug } = await params;
  const group = getCatalogGroup(groupSlug);
  if (!group) notFound();

  const rows = await prisma.product.findMany({
    where: {
      catalogGroup: groupSlug,
      isActive: true,
      wholesaler: { isActive: true },
    },
    include: {
      category: { select: { name: true } },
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

  const brands = Array.from(new Set(rows.map((r) => r.brand)));
  const items: DrawerProductItem[] = rows.map((p) => ({
    id: p.id,
    name: p.name,
    brand: p.brand,
    description: p.description,
    imageUrl: normalizeImageUrl(p.imageUrl) || group.coverImage,
    unit: p.unit,
    minOrderQty: p.minOrderQty,
    mrp: p.mrp ? Number(p.mrp) : null,
    categoryName: p.category.name,
    isNewArrival: p.isNewArrival,
    inStock: Boolean(
      p.inventory?.isAvailable && (p.inventory?.quantityAvailable ?? 0) > 0
    ),
    stockQty: p.inventory?.quantityAvailable ?? 0,
    wholesalerName: p.wholesaler.businessName,
    wholesalerCity: p.wholesaler.city,
    wholesalerState: p.wholesaler.state,
    wholesalerVerified: p.wholesaler.verificationStatus === "VERIFIED",
  }));

  return (
    <main className="mx-auto max-w-7xl px-4 sm:px-6 py-10 space-y-8 flex-1 w-full">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          href="/#catalogue"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0071e3] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to All Products
        </Link>
        <div className="flex items-center gap-2 text-xs text-[#6e6e73]">
          <span className="rounded-full bg-white border border-black/[0.08] px-3 py-1 font-semibold text-[#1d1d1f]">
            {brands.length} Companies Available
          </span>
          <span className="rounded-full bg-white border border-black/[0.08] px-3 py-1 font-semibold text-[#1d1d1f]">
            {rows.length} Wholesale SKUs
          </span>
        </div>
      </div>

      {/* macOS Group Window Banner */}
      <div className="rounded-[22px] macos-window p-6 sm:p-8 flex flex-col md:flex-row items-center gap-6">
        <ProductVisual
          imageUrl={group.coverImage}
          name={group.name}
          className="h-40 w-40 sm:h-48 sm:w-48 rounded-2xl border border-black/[0.07] shrink-0"
        />
        <div className="space-y-3 flex-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0071e3]/10 px-3 py-1 text-xs font-semibold text-[#0071e3]">
            Multi-Company Wholesale Showcase
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1d1d1f]">
            {group.name}
          </h1>
          <p className="text-sm text-[#6e6e73] max-w-2xl">{group.tagline}</p>
          <div className="flex flex-wrap gap-2 pt-1">
            {brands.map((brand) => (
              <span
                key={brand}
                className="rounded-full bg-[#f5f5f7] border border-black/[0.07] px-3 py-1 text-xs font-semibold text-[#1d1d1f]"
              >
                {brand}
              </span>
            ))}
          </div>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-black/[0.08] bg-white p-10 text-center text-sm text-[#6e6e73]">
          No active listings published in this product group yet.
        </div>
      ) : (
        <ProductGroupInteractiveGrid items={items} />
      )}
    </main>
  );
}

export default function ProductGroupPage({
  params,
}: {
  params: Promise<{ group: string }>;
}) {
  return (
    <div className="min-h-screen w-full min-w-0 flex flex-col bg-[#f5f5f7]">
      <PublicHeader />
      <Suspense fallback={<LoadingState label="Loading competing brand listings..." />}>
        <GroupBrandsContent params={params} />
      </Suspense>
      <PublicFooter />
    </div>
  );
}
