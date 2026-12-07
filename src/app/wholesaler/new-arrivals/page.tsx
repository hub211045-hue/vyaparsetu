"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Sparkles, Plus, Edit3 } from "lucide-react";
import { formatINR } from "@/lib/utils";
import { useToast } from "@/components/ToastProvider";
import { ProductVisual } from "@/components/ProductVisual";
import { Card, EmptyState, LoadingState } from "@/components/ui";

interface ArrivalProduct {
  id: string;
  name: string;
  brand: string;
  imageUrl?: string | null;
  sellingPrice: number;
  unit: string;
  isNewArrival: boolean;
  inventory?: { quantityAvailable: number } | null;
}

export default function WholesalerNewArrivalsPage() {
  const { pushToast } = useToast();
  const [products, setProducts] = useState<ArrivalProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    fetch("/api/wholesaler/products?newArrivals=true")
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
  }, [reloadTick]);

  async function removeFromArrivals(id: string) {
    const res = await fetch(`/api/wholesaler/products/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isNewArrival: false }),
    });
    if (res.ok) {
      pushToast("Removed from New Arrivals highlight", "info");
      setReloadTick((t) => t + 1);
    }
  }

  if (loading) return <LoadingState label="Loading new arrivals..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">New Product Arrivals</h1>
          <p className="text-sm text-slate-600">
            Highlighted launches automatically showcased and notified to all connected kirana stores.
          </p>
        </div>
        <Link
          href="/wholesaler/products/new"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071e3] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
        >
          <Plus className="h-4 w-4" />
          Launch New Arrival
        </Link>
      </div>

      {products.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-6 w-6" />}
          title="No products flagged as New Arrivals"
          description="Check 'Mark as New Arrival' when adding or editing any SKU to promote it to retailers."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {products.map((p) => (
            <Card key={p.id} className="overflow-hidden flex flex-col justify-between">
              <div>
                <ProductVisual
                  imageUrl={p.imageUrl}
                  name={p.name}
                  brand={p.brand}
                  className="h-44 w-full border-b border-slate-100"
                />
                <div className="p-4 space-y-1.5">
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
                    {p.brand} · NEW LAUNCH
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 pt-1">{p.name}</h3>
                  <p className="text-sm font-extrabold text-[#0071e3]">
                    {formatINR(p.sellingPrice)} / {p.unit}
                  </p>
                  <p className="text-xs text-slate-500">
                    Stock: {p.inventory?.quantityAvailable ?? 0} {p.unit}
                  </p>
                </div>
              </div>
              <div className="border-t border-slate-100 p-3 flex items-center justify-between gap-2">
                <Link
                  href={`/wholesaler/products/${p.id}/edit`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071e3] hover:underline"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit SKU
                </Link>
                <button
                  type="button"
                  onClick={() => removeFromArrivals(p.id)}
                  className="text-xs font-medium text-slate-500 hover:text-slate-900"
                >
                  Unmark New
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
