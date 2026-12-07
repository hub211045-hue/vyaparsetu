"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Search, ShoppingCart, Sparkles, Package } from "lucide-react";
import { formatINR } from "@/lib/utils";
import { useCart } from "@/components/CartProvider";
import { useToast } from "@/components/ToastProvider";
import { ProductVisual } from "@/components/ProductVisual";
import { PerspectiveCard } from "@/components/motion/PerspectiveCard";
import {
  ProductQuickDrawer,
  type DrawerProductItem,
} from "@/components/ProductQuickDrawer";
import { Card, EmptyState, LoadingState } from "@/components/ui";

interface CatalogueProduct {
  id: string;
  name: string;
  brand: string;
  description?: string | null;
  imageUrl?: string | null;
  sellingPrice: number;
  mrp?: number | null;
  unit: string;
  minOrderQty: number;
  isNewArrival: boolean;
  category: { id: string; name: string };
  wholesaler: { id: string; businessName: string; city: string };
  inventory?: { quantityAvailable: number; isAvailable: boolean } | null;
}

function CatalogueInner() {
  const searchParams = useSearchParams();
  const initialWholesaler = searchParams.get("wholesalerId") || "";
  const { addItem } = useCart();
  const { pushToast } = useToast();

  const [products, setProducts] = useState<CatalogueProduct[]>([]);
  const [wholesalers, setWholesalers] = useState<Array<{ id: string; businessName: string }>>([]);
  const [selectedWholesaler, setSelectedWholesaler] = useState(initialWholesaler);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, number>>({});
  const [activeProduct, setActiveProduct] = useState<CatalogueProduct | null>(null);

  useEffect(() => {
    let active = true;
    const qs = selectedWholesaler ? `?wholesalerId=${selectedWholesaler}` : "";
    fetch(`/api/shopkeeper/catalogue${qs}`)
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        setProducts(d.products ?? []);
        if (d.connectedWholesalers) setWholesalers(d.connectedWholesalers);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedWholesaler]);

  const filtered = products.filter((p) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.brand.toLowerCase().includes(q) ||
      p.wholesaler.businessName.toLowerCase().includes(q)
    );
  });

  if (loading) return <LoadingState label="Loading authorized wholesaler catalogues..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Private Wholesale Catalogue</h1>
        <p className="text-sm text-slate-600">
          Confidential contract pricing and real stock exclusively from your connected wholesalers.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search SKU, brand, or supplier..."
            className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
          />
        </div>

        <select
          value={selectedWholesaler}
          onChange={(e) => setSelectedWholesaler(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 focus:border-[#0071e3] focus:outline-hidden"
        >
          <option value="">All Connected Wholesalers</option>
          {wholesalers.map((w) => (
            <option key={w.id} value={w.id}>
              {w.businessName}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Package className="h-6 w-6" />}
          title="No catalogue items available"
          description="Connect with verified wholesalers in 'My Wholesalers' or clear search filters."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((p) => {
            const avail = p.inventory?.quantityAvailable ?? 0;
            const inStock = Boolean(p.inventory?.isAvailable && avail > 0);
            const qty = qtyDrafts[p.id] ?? p.minOrderQty;
            return (
              <PerspectiveCard key={p.id} intensity={5}>
                <Card className="group overflow-hidden flex flex-col justify-between h-full">
                <button
                  type="button"
                  onClick={() => setActiveProduct(p)}
                  className="text-left w-full focus:outline-hidden"
                >
                  <div className="relative">
                    <ProductVisual
                      imageUrl={p.imageUrl}
                      name={p.name}
                      brand={p.brand}
                      className="h-44 w-full border-b border-slate-100"
                    />
                    <span className="absolute top-2.5 left-2.5 rounded-full bg-white/90 backdrop-blur-md border border-black/[0.08] px-2.5 py-0.5 text-[11px] font-semibold text-[#1d1d1f]">
                      {p.brand}
                    </span>
                    {p.isNewArrival && (
                      <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-[#1d1d1f]/85 backdrop-blur-md px-2 py-0.5 text-[10px] font-semibold text-white">
                        <Sparkles className="h-3 w-3 text-amber-300" />
                        New
                      </span>
                    )}
                  </div>

                  <div className="p-4 space-y-2">
                    <p className="text-[11px] font-semibold text-slate-500">
                      {p.wholesaler.businessName} · {p.category.name}
                    </p>
                    <h3 className="text-sm font-bold text-slate-900 group-hover:text-[#0071e3] transition-colors">
                      {p.name}
                    </h3>
                    <div className="flex items-baseline gap-2">
                      <span className="text-base font-extrabold text-[#0071e3]">
                        {formatINR(p.sellingPrice)}
                      </span>
                      <span className="text-xs text-slate-500">/ {p.unit}</span>
                      {p.mrp && (
                        <span className="text-xs text-slate-400 line-through">
                          MRP {formatINR(p.mrp)}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      MOQ: <strong>{p.minOrderQty} {p.unit}</strong> ·{" "}
                      <span className={inStock ? "text-teal-700 font-semibold" : "text-rose-600 font-semibold"}>
                        {inStock ? `${avail} available` : "Out of Stock"}
                      </span>
                    </p>
                  </div>
                </button>

                <div className="border-t border-slate-100 bg-slate-50/70 p-3.5 flex items-center gap-2">
                  <input
                    type="number"
                    min={p.minOrderQty}
                    max={Math.max(avail, p.minOrderQty)}
                    value={qty}
                    onChange={(e) =>
                      setQtyDrafts((prev) => ({
                        ...prev,
                        [p.id]: Math.max(p.minOrderQty, Number(e.target.value) || p.minOrderQty),
                      }))
                    }
                    className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                  />
                  <button
                    type="button"
                    disabled={!inStock}
                    onClick={() => {
                      addItem(
                        {
                          productId: p.id,
                          name: p.name,
                          brand: p.brand,
                          unit: p.unit,
                          imageUrl: p.imageUrl,
                          sellingPrice: p.sellingPrice,
                          minOrderQty: p.minOrderQty,
                          wholesalerId: p.wholesaler.id,
                          wholesalerName: p.wholesaler.businessName,
                        },
                        qty
                      );
                      pushToast(`Added ${qty} ${p.unit} of ${p.name} to cart`, "success");
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0071e3] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors disabled:opacity-40"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" />
                    Add to Order
                  </button>
                </div>
              </Card>
              </PerspectiveCard>
            );
          })}
        </div>
      )}

      <ProductQuickDrawer
        product={
          activeProduct
            ? {
                id: activeProduct.id,
                name: activeProduct.name,
                brand: activeProduct.brand,
                description: activeProduct.description,
                imageUrl: activeProduct.imageUrl || "/products/rice-basmati.jpg",
                unit: activeProduct.unit,
                minOrderQty: activeProduct.minOrderQty,
                mrp: activeProduct.mrp,
                sellingPrice: activeProduct.sellingPrice,
                categoryName: activeProduct.category.name,
                isNewArrival: activeProduct.isNewArrival,
                inStock: Boolean(
                  activeProduct.inventory?.isAvailable &&
                    (activeProduct.inventory?.quantityAvailable ?? 0) > 0
                ),
                stockQty: activeProduct.inventory?.quantityAvailable ?? 0,
                wholesalerName: activeProduct.wholesaler.businessName,
                wholesalerCity: activeProduct.wholesaler.city,
                wholesalerVerified: true,
              }
            : null
        }
        open={Boolean(activeProduct)}
        onClose={() => setActiveProduct(null)}
        alternatives={
          activeProduct
            ? filtered
                .filter((x) => x.category.id === activeProduct.category.id)
                .map((x): DrawerProductItem => ({
                  id: x.id,
                  name: x.name,
                  brand: x.brand,
                  description: x.description,
                  imageUrl: x.imageUrl || "/products/rice-basmati.jpg",
                  unit: x.unit,
                  minOrderQty: x.minOrderQty,
                  mrp: x.mrp,
                  sellingPrice: x.sellingPrice,
                  categoryName: x.category.name,
                  isNewArrival: x.isNewArrival,
                  inStock: Boolean(
                    x.inventory?.isAvailable &&
                      (x.inventory?.quantityAvailable ?? 0) > 0
                  ),
                  stockQty: x.inventory?.quantityAvailable ?? 0,
                  wholesalerName: x.wholesaler.businessName,
                  wholesalerCity: x.wholesaler.city,
                  wholesalerVerified: true,
                }))
            : []
        }
        onSelectAlternative={(item) => {
          const found = products.find((p) => p.id === item.id);
          if (found) setActiveProduct(found);
        }}
        footer={
          activeProduct && (
            <div className="flex items-center gap-2.5">
              <input
                type="number"
                min={activeProduct.minOrderQty}
                max={Math.max(
                  activeProduct.inventory?.quantityAvailable ?? 0,
                  activeProduct.minOrderQty
                )}
                value={qtyDrafts[activeProduct.id] ?? activeProduct.minOrderQty}
                onChange={(e) =>
                  setQtyDrafts((prev) => ({
                    ...prev,
                    [activeProduct.id]: Math.max(
                      activeProduct.minOrderQty,
                      Number(e.target.value) || activeProduct.minOrderQty
                    ),
                  }))
                }
                className="w-24 rounded-xl border border-black/[0.12] bg-white px-3 py-2.5 text-sm font-bold text-[#1d1d1f]"
              />
              <button
                type="button"
                disabled={
                  !(
                    activeProduct.inventory?.isAvailable &&
                    (activeProduct.inventory?.quantityAvailable ?? 0) > 0
                  )
                }
                onClick={() => {
                  const q =
                    qtyDrafts[activeProduct.id] ?? activeProduct.minOrderQty;
                  addItem(
                    {
                      productId: activeProduct.id,
                      name: activeProduct.name,
                      brand: activeProduct.brand,
                      unit: activeProduct.unit,
                      imageUrl: activeProduct.imageUrl,
                      sellingPrice: activeProduct.sellingPrice,
                      minOrderQty: activeProduct.minOrderQty,
                      wholesalerId: activeProduct.wholesaler.id,
                      wholesalerName: activeProduct.wholesaler.businessName,
                    },
                    q
                  );
                  pushToast(
                    `Added ${q} ${activeProduct.unit} of ${activeProduct.name} to cart`,
                    "success"
                  );
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0071e3] px-4 py-3 text-xs font-bold text-white hover:bg-[#005bb5] transition-colors disabled:opacity-40"
              >
                <ShoppingCart className="h-4 w-4" />
                Add to Order
              </button>
            </div>
          )
        }
      />
    </div>
  );
}

export default function ShopkeeperCataloguePage() {
  return (
    <Suspense fallback={<LoadingState label="Preparing private catalogue..." />}>
      <CatalogueInner />
    </Suspense>
  );
}
