"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookmarkCheck,
  ShoppingCart,
  Trash2,
  ArrowRight,
  Gift,
  Layers,
} from "lucide-react";
import { formatDateTime, formatINR } from "@/lib/utils";
import { useCart } from "@/components/CartProvider";
import { useToast } from "@/components/ToastProvider";
import { ProductVisual } from "@/components/ProductVisual";
import { Card, EmptyState, LoadingState, StatCard } from "@/components/ui";

interface TemplateItem {
  productId: string;
  name: string;
  brand: string;
  unit: string;
  imageUrl?: string | null;
  mrp?: number;
  sellingPrice: number;
  minOrderQty: number;
  hsnCode?: string | null;
  gstRate?: number;
  barcode?: string | null;
  wholesaleSlabs?: unknown;
  schemeBuyQty?: number | null;
  schemeFreeQty?: number | null;
  quantity: number;
  unavailable?: boolean;
}

interface OrderTemplateRow {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  wholesaler: {
    id: string;
    businessName: string;
    city: string;
    state?: string;
  };
  items: TemplateItem[];
}

export default function ShopkeeperTemplatesPage() {
  const router = useRouter();
  const { addItem } = useCart();
  const { pushToast } = useToast();
  const [templates, setTemplates] = useState<OrderTemplateRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    fetch("/api/shopkeeper/templates")
      .then((r) => r.json())
      .then((d) => {
        if (active) setTemplates(d.templates ?? []);
      })
      .catch(() => {
        if (active) pushToast("Failed to load saved order lists", "error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick, pushToast]);

  function loadTemplateToCart(template: OrderTemplateRow) {
    const validItems = template.items.filter((i) => !i.unavailable);
    if (validItems.length === 0) {
      pushToast(
        "None of the products in this list are currently active in the catalogue.",
        "error"
      );
      return;
    }

    for (const item of validItems) {
      addItem(
        {
          productId: item.productId,
          name: item.name,
          brand: item.brand,
          unit: item.unit,
          imageUrl: item.imageUrl ?? undefined,
          mrp: item.mrp,
          sellingPrice: Number(item.sellingPrice),
          minOrderQty: item.minOrderQty || 1,
          hsnCode: item.hsnCode ?? undefined,
          gstRate: item.gstRate ?? 0,
          barcode: item.barcode ?? undefined,
          wholesaleSlabs: Array.isArray(item.wholesaleSlabs)
            ? (item.wholesaleSlabs as Array<{ minQty: number; unitPrice: number }>)
            : undefined,
          schemeBuyQty: item.schemeBuyQty ?? null,
          schemeFreeQty: item.schemeFreeQty ?? null,
          wholesalerId: template.wholesaler.id,
          wholesalerName: template.wholesaler.businessName,
          wholesalerState: template.wholesaler.state,
        },
        Math.max(item.quantity, item.minOrderQty || 1)
      );
    }

    const skipped = template.items.length - validItems.length;
    pushToast(
      skipped > 0
        ? `Loaded ${validItems.length} items to Cart (${skipped} discontinued items skipped)`
        : `Loaded "${template.name}" (${validItems.length} items) into Cart!`,
      "success"
    );
    router.push("/shopkeeper/cart");
  }

  async function deleteTemplate(template: OrderTemplateRow) {
    const res = await fetch(`/api/shopkeeper/templates/${template.id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      pushToast("Failed to delete template", "error");
      return;
    }
    pushToast(`Deleted template "${template.name}"`, "success");
    setReloadTick((t) => t + 1);
  }

  if (loading) return <LoadingState label="Loading saved order templates..." />;

  const totalItems = templates.reduce((s, t) => s + t.items.length, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Saved Monthly Order Templates
          </h1>
          <p className="text-sm text-slate-600">
            1-click reload your recurring grocery, FMCG, or kirana stock lists directly into Cart.
          </p>
        </div>
        <Link
          href="/shopkeeper/catalogue"
          className="inline-flex items-center gap-2 rounded-xl bg-[#0071e3] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#005bb5] transition-colors"
        >
          Browse Catalogue
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Saved Order Lists"
          value={templates.length}
          icon={<BookmarkCheck className="h-5 w-5" />}
        />
        <StatCard
          label="Saved SKUs Across Lists"
          value={totalItems}
          icon={<Layers className="h-5 w-5" />}
        />
        <StatCard
          label="How To Create More"
          value="Cart / Orders"
          hint='Save any Cart or past Order using "Save List"'
          tone="emerald"
        />
      </div>

      {templates.length === 0 ? (
        <EmptyState
          icon={<BookmarkCheck className="h-7 w-7" />}
          title="No saved order lists yet"
          description='Add items in Cart or open Past Orders and click "Save List" to save weekly or monthly kirana order lists for 1-click re-ordering.'
          action={
            <Link
              href="/shopkeeper/catalogue"
              className="rounded-xl bg-[#0071e3] px-4 py-2 text-sm font-semibold text-white hover:bg-[#005bb5]"
            >
              Start Building in Catalogue
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {templates.map((tpl) => {
            const estimatedTotal = tpl.items
              .filter((i) => !i.unavailable)
              .reduce((s, i) => s + Number(i.sellingPrice) * i.quantity, 0);

            return (
              <Card key={tpl.id} className="p-5 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">
                        {tpl.name}
                      </h3>
                      <p className="text-xs text-slate-500">
                        Supplier:{" "}
                        <span className="font-semibold text-slate-700">
                          {tpl.wholesaler.businessName}
                        </span>{" "}
                        ({tpl.wholesaler.city}) · Saved{" "}
                        {formatDateTime(tpl.updatedAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteTemplate(tpl)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700 transition-colors"
                      title="Delete saved list"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/50">
                    {tpl.items.slice(0, 5).map((item) => (
                      <div
                        key={item.productId}
                        className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ProductVisual
                            imageUrl={item.imageUrl}
                            name={item.name}
                            brand={item.brand}
                            className="h-9 w-9 rounded-lg border border-slate-200 shrink-0 p-1"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">
                              {item.name}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                              <span>
                                {item.quantity} {item.unit} ×{" "}
                                {formatINR(item.sellingPrice)}
                              </span>
                              {item.schemeBuyQty && item.schemeFreeQty && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 px-1.5 py-0.2 font-semibold text-emerald-700">
                                  <Gift className="h-2.5 w-2.5" />
                                  Buy {item.schemeBuyQty} Get {item.schemeFreeQty} Free
                                </span>
                              )}
                              {item.unavailable && (
                                <span className="rounded bg-rose-50 px-1.5 text-rose-700 font-semibold">
                                  Currently Unavailable
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <span className="font-bold text-slate-900 tabular-nums shrink-0">
                          {formatINR(Number(item.sellingPrice) * item.quantity)}
                        </span>
                      </div>
                    ))}
                    {tpl.items.length > 5 && (
                      <div className="px-3 py-1.5 text-center text-[11px] font-medium text-slate-500">
                        + {tpl.items.length - 5} more items in this list
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-slate-500">
                      Est. Base Value ({tpl.items.length} SKUs)
                    </p>
                    <p className="text-base font-extrabold text-slate-900 tabular-nums">
                      {formatINR(estimatedTotal)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => loadTemplateToCart(tpl)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
                  >
                    <ShoppingCart className="h-4 w-4" />
                    Load All into Cart
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
