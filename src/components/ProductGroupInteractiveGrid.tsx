"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Building2,
  CheckCircle2,
  Lock,
  Sparkles,
  PackageCheck,
  ArrowRight,
} from "lucide-react";
import { formatINR } from "@/lib/utils";
import { PerspectiveCard } from "@/components/motion/PerspectiveCard";
import {
  ProductQuickDrawer,
  type DrawerProductItem,
} from "@/components/ProductQuickDrawer";

export function ProductGroupInteractiveGrid({
  items,
}: {
  items: DrawerProductItem[];
}) {
  const [selected, setSelected] = useState<DrawerProductItem | null>(null);

  return (
    <>
      <div className="w-full min-w-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {items.map((p) => (
          <PerspectiveCard
            key={p.id}
            className="w-full min-w-0 flex flex-col overflow-hidden rounded-[20px] border border-black/[0.08] bg-white shadow-[0_2px_10px_rgba(0,0,0,0.03)] hover:shadow-[0_14px_34px_rgba(0,0,0,0.08)]"
          >
            <button
              type="button"
              onClick={() => setSelected(p)}
              className="group flex flex-1 flex-col text-left w-full min-w-0 focus:outline-hidden"
            >
              <div className="relative h-48 sm:h-56 w-full min-w-0 bg-white p-3 border-b border-black/[0.06] overflow-hidden flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.imageUrl}
                  alt={p.name}
                  className="max-h-full max-w-full w-auto h-auto object-contain transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105"
                />
                {p.isNewArrival && (
                  <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-[#1d1d1f]/85 backdrop-blur-md px-2.5 py-0.5 text-[10px] font-semibold text-white shadow-2xs">
                    <Sparkles className="h-3 w-3 text-amber-300" />
                    New Arrival
                  </span>
                )}
                <span className="absolute top-3 left-3 rounded-full bg-white/90 backdrop-blur-md border border-black/[0.08] px-2.5 py-0.5 text-[11px] font-semibold text-[#1d1d1f] shadow-2xs">
                  {p.brand}
                </span>
              </div>

              <div className="flex flex-1 flex-col justify-between p-5 space-y-4 w-full">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#6e6e73]">
                    <span>{p.categoryName}</span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        p.inStock ? "text-[#1d8348]" : "text-[#ff3b30]"
                      }`}
                    >
                      <PackageCheck className="h-3.5 w-3.5" />
                      {p.inStock ? "In Stock" : "Out of Stock"}
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-[#1d1d1f] group-hover:text-[#0071e3] transition-colors">
                    {p.name}
                  </h2>
                  {p.description && (
                    <p className="text-xs text-[#6e6e73] line-clamp-2">
                      {p.description}
                    </p>
                  )}

                  <div className="pt-2 flex flex-wrap items-center gap-2 text-xs tabular-nums">
                    {p.mrp && (
                      <span className="rounded-lg bg-[#f5f5f7] px-2.5 py-1 font-semibold text-[#1d1d1f]">
                        MRP: {formatINR(Number(p.mrp))} / {p.unit}
                      </span>
                    )}
                    <span className="rounded-lg bg-[#0071e3]/[0.08] px-2.5 py-1 font-semibold text-[#0071e3]">
                      MOQ: {p.minOrderQty} {p.unit}
                    </span>
                  </div>
                </div>

                <div className="border-t border-black/[0.06] pt-3 space-y-1.5 w-full">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-[#1d1d1f] truncate">
                      <Building2 className="h-3.5 w-3.5 text-[#0071e3] shrink-0" />
                      <span className="truncate">{p.wholesalerName}</span>
                    </span>
                    {p.wholesalerVerified && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#6e6e73]">
                    <span>
                      {[p.wholesalerCity, p.wholesalerState].filter(Boolean).join(", ")}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#86868b] group-hover:text-[#0071e3] group-hover:translate-x-0.5 transition-all" />
                  </div>
                </div>
              </div>
            </button>
          </PerspectiveCard>
        ))}
      </div>

      <ProductQuickDrawer
        product={selected}
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        alternatives={items}
        onSelectAlternative={(item) => setSelected(item)}
        footer={
          <Link
            href="/login"
            className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#0071e3] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
          >
            <Lock className="h-3.5 w-3.5" />
            Sign In as Shopkeeper for Private Trade Rate
          </Link>
        }
      />
    </>
  );
}
