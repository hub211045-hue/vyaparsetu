"use client";

import React, { useEffect, useState } from "react";
import { Sparkles, ShoppingCart } from "lucide-react";
import { formatINR } from "@/lib/utils";
import { useCart } from "@/components/CartProvider";
import { useToast } from "@/components/ToastProvider";
import { ProductVisual } from "@/components/ProductVisual";
import { PerspectiveCard } from "@/components/motion/PerspectiveCard";
import { Card, EmptyState, LoadingState } from "@/components/ui";

interface ArrivalSku {
  id: string;
  name: string;
  brand: string;
  imageUrl?: string | null;
  sellingPrice: number;
  mrp?: number | null;
  unit: string;
  minOrderQty: number;
  wholesaler: { id: string; businessName: string; city: string };
  inventory?: { quantityAvailable: number; isAvailable: boolean } | null;
}

export default function ShopkeeperNewArrivalsPage() {
  const { addItem } = useCart();
  const { pushToast } = useToast();
  const [products, setProducts] = useState<ArrivalSku[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/shopkeeper/catalogue?newArrivals=true")
      .then((r) => r.json())
      .then((d) => {
        if (active) setProducts(d.products ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingState label="Loading new launches..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Newly Launched Products</h1>
        <p className="text-sm text-slate-600">
          Fresh launches announced by your connected wholesale suppliers.
        </p>
      </div>

      {products.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-6 w-6" />}
          title="No new arrivals right now"
          description="Check back soon or explore your wholesalers' complete catalogues."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {products.map((p) => {
            const avail = p.inventory?.quantityAvailable ?? 0;
            const inStock = Boolean(p.inventory?.isAvailable && avail > 0);
            return (
              <PerspectiveCard key={p.id} intensity={5}>
                <Card className="group overflow-hidden flex flex-col justify-between h-full">
                <div>
                  <ProductVisual
                    imageUrl={p.imageUrl}
                    name={p.name}
                    brand={p.brand}
                    className="h-44 w-full border-b border-slate-100"
                  />
                  <div className="p-4 space-y-1.5">
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
                      {p.brand} · {p.wholesaler.businessName}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 pt-1">{p.name}</h3>
                    <p className="text-base font-extrabold text-[#0071e3]">
                      {formatINR(p.sellingPrice)} / {p.unit}
                    </p>
                    <p className="text-xs text-slate-500">
                      MOQ: {p.minOrderQty} {p.unit} · {avail} in stock
                    </p>
                  </div>
                </div>
                <div className="p-3.5 border-t border-slate-100">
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
                        p.minOrderQty
                      );
                      pushToast(`Added ${p.minOrderQty} ${p.unit} of ${p.name} to cart`, "success");
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors disabled:opacity-40"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" />
                    Order Opening Stock ({p.minOrderQty} {p.unit})
                  </button>
                </div>
              </Card>
              </PerspectiveCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
