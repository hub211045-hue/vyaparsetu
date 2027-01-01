"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Search,
  ShoppingCart,
  Sparkles,
  Package,
  ScanBarcode,
  FileText,
  Gift,
  TrendingUp,
} from "lucide-react";
import {
  calculateEffectivePricing,
  parseWholesaleSlabs,
  type WholesaleSlab,
} from "@/lib/services/pricing.service";
import { formatINR } from "@/lib/utils";
import { useCart } from "@/components/CartProvider";
import { useToast } from "@/components/ToastProvider";
import { ProductVisual } from "@/components/ProductVisual";
import { PerspectiveCard } from "@/components/motion/PerspectiveCard";
import { BarcodeScannerModal } from "@/components/BarcodeScannerModal";
import {
  ProductQuickDrawer,
  type DrawerProductItem,
} from "@/components/ProductQuickDrawer";
import { Card, EmptyState, LoadingState, Modal } from "@/components/ui";

interface CatalogueProduct {
  id: string;
  name: string;
  brand: string;
  sku?: string | null;
  barcode?: string | null;
  hsnCode?: string | null;
  gstRate?: number;
  wholesaleSlabs?: WholesaleSlab[] | unknown;
  schemeBuyQty?: number | null;
  schemeFreeQty?: number | null;
  description?: string | null;
  imageUrl?: string | null;
  sellingPrice: number;
  mrp?: number | null;
  unit: string;
  minOrderQty: number;
  isNewArrival: boolean;
  category: { id: string; name: string };
  wholesaler: { id: string; businessName: string; city: string; state?: string };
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
  const [scannerOpen, setScannerOpen] = useState(false);
  const [parchiOpen, setParchiOpen] = useState(false);
  const [parchiText, setParchiText] = useState("");
  const [parchiLoading, setParchiLoading] = useState(false);
  const [parchiMatches, setParchiMatches] = useState<
    Array<{
      rawLine: string;
      requestedQty: number;
      confidence: number;
      matchedProduct: {
        id: string;
        name: string;
        brand: string;
        unit: string;
        sellingPrice: number;
        minOrderQty: number;
        wholesalerId: string;
        wholesalerName: string;
      } | null;
    }>
  >([]);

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
      p.wholesaler.businessName.toLowerCase().includes(q) ||
      (p.barcode || "").toLowerCase().includes(q) ||
      (p.sku || "").toLowerCase().includes(q)
    );
  });

  function toCartInput(p: CatalogueProduct) {
    return {
      productId: p.id,
      name: p.name,
      brand: p.brand,
      unit: p.unit,
      imageUrl: p.imageUrl,
      sellingPrice: Number(p.sellingPrice),
      mrp: p.mrp ? Number(p.mrp) : null,
      hsnCode: p.hsnCode ?? null,
      gstRate: Number(p.gstRate ?? 0),
      barcode: p.barcode ?? null,
      wholesaleSlabs: parseWholesaleSlabs(p.wholesaleSlabs),
      schemeBuyQty: p.schemeBuyQty ?? null,
      schemeFreeQty: p.schemeFreeQty ?? null,
      minOrderQty: p.minOrderQty,
      wholesalerId: p.wholesaler.id,
      wholesalerName: p.wholesaler.businessName,
      wholesalerState: p.wholesaler.state ?? null,
    };
  }

  function handleBarcodeDetected(code: string) {
    const clean = code.trim().toLowerCase();
    const hit = products.find(
      (p) =>
        (p.barcode && p.barcode.toLowerCase() === clean) ||
        (p.sku && p.sku.toLowerCase() === clean)
    );
    if (hit) {
      setActiveProduct(hit);
      pushToast(`Matched SKU: ${hit.name}`, "success");
    } else {
      setQuery(code);
      pushToast(`Filtered catalogue for barcode/SKU "${code}"`, "info");
    }
  }

  async function runParchiParse(e: React.FormEvent) {
    e.preventDefault();
    if (!parchiText.trim()) return;
    setParchiLoading(true);
    try {
      const res = await fetch("/api/shopkeeper/ai/parchi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: parchiText,
          wholesalerId: selectedWholesaler || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to parse order text");
      setParchiMatches(json.matches ?? []);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", "error");
    } finally {
      setParchiLoading(false);
    }
  }

  function addAllParchiMatches() {
    let added = 0;
    for (const m of parchiMatches) {
      if (!m.matchedProduct) continue;
      const fullProd = products.find((p) => p.id === m.matchedProduct!.id);
      if (fullProd) {
        addItem(toCartInput(fullProd), m.requestedQty);
      } else {
        addItem(
          {
            productId: m.matchedProduct.id,
            name: m.matchedProduct.name,
            brand: m.matchedProduct.brand,
            unit: m.matchedProduct.unit,
            sellingPrice: m.matchedProduct.sellingPrice,
            minOrderQty: m.matchedProduct.minOrderQty,
            wholesalerId: m.matchedProduct.wholesalerId,
            wholesalerName: m.matchedProduct.wholesalerName,
          },
          m.requestedQty
        );
      }
      added += 1;
    }
    if (added > 0) {
      pushToast(`Added ${added} matched items into your wholesale cart!`, "success");
      setParchiOpen(false);
      setParchiMatches([]);
      setParchiText("");
    }
  }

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

        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:border-[#0071e3] hover:text-[#0071e3] transition-colors"
        >
          <ScanBarcode className="h-4 w-4" />
          Scan Barcode
        </button>

        <button
          type="button"
          onClick={() => setParchiOpen(true)}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1d1d1f] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
        >
          <FileText className="h-4 w-4 text-amber-300" />
          AI Parchi Order
        </button>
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
            const slabs = parseWholesaleSlabs(p.wholesaleSlabs);
            const pricing = calculateEffectivePricing({
              basePrice: Number(p.sellingPrice),
              mrp: p.mrp ? Number(p.mrp) : null,
              quantity: qty,
              wholesaleSlabs: slabs,
              schemeBuyQty: p.schemeBuyQty,
              schemeFreeQty: p.schemeFreeQty,
            });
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
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="text-base font-extrabold text-[#0071e3]">
                        {formatINR(pricing.unitPrice)}
                      </span>
                      <span className="text-xs text-slate-500">/ {p.unit}</span>
                      {p.mrp && (
                        <span className="text-xs text-slate-400 line-through">
                          MRP {formatINR(p.mrp)}
                        </span>
                      )}
                      {pricing.retailerMarginPercent !== null && pricing.retailerMarginPercent > 0 && (
                        <span className="rounded-md bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 inline-flex items-center gap-0.5">
                          <TrendingUp className="h-2.5 w-2.5" />
                          {pricing.retailerMarginPercent}% Margin
                        </span>
                      )}
                    </div>
                    {(slabs.length > 0 || (p.schemeBuyQty && p.schemeFreeQty)) && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {p.schemeBuyQty && p.schemeFreeQty && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            <Gift className="h-2.5 w-2.5" />
                            Buy {p.schemeBuyQty} Get {p.schemeFreeQty} Free
                          </span>
                        )}
                        {slabs.length > 0 && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            Bulk from {formatINR(slabs[slabs.length - 1].unitPrice)}/{p.unit} ({slabs[slabs.length - 1].minQty}+)
                          </span>
                        )}
                      </div>
                    )}
                    <p className="text-[11px] text-slate-500">
                      MOQ: <strong>{p.minOrderQty} {p.unit}</strong>
                      {Number(p.gstRate ?? 0) > 0 ? ` · +${p.gstRate}% GST` : ""} ·{" "}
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
                      addItem(toCartInput(p), qty);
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
                  addItem(toCartInput(activeProduct), q);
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

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleBarcodeDetected}
      />

      <Modal
        open={parchiOpen}
        onClose={() => setParchiOpen(false)}
        title="AI Smart Parchi / Quick-Text Order Builder"
        subtitle="Paste your handwritten order list or WhatsApp text (e.g. '10 carton oil, 5 box soap, 20 bag basmati') — VyaparSetu auto-matches verified supplier SKUs"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={runParchiParse} className="space-y-4 text-xs">
          <textarea
            rows={4}
            required
            value={parchiText}
            onChange={(e) => setParchiText(e.target.value)}
            placeholder={"10 carton fortune mustard oil\n5 box colgate strong teeth\n20 bag rozana basmati rice"}
            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm leading-relaxed focus:border-[#0071e3] focus:outline-hidden"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setParchiOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 font-semibold"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={parchiLoading}
              className="rounded-xl bg-[#0071e3] px-4 py-2 font-semibold text-white hover:bg-[#005bb5]"
            >
              {parchiLoading ? "Matching SKUs..." : "Match Products from Catalogue"}
            </button>
          </div>
        </form>

        {parchiMatches.length > 0 && (
          <div className="mt-4 space-y-2.5 border-t border-slate-200 pt-4 text-xs">
            <div className="flex items-center justify-between">
              <p className="font-bold text-slate-900">
                Matched {parchiMatches.filter((m) => m.matchedProduct).length} of {parchiMatches.length} lines
              </p>
              <button
                type="button"
                onClick={addAllParchiMatches}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <ShoppingCart className="h-3.5 w-3.5" />
                Add All Matched to Cart
              </button>
            </div>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {parchiMatches.map((m, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl border p-2.5 flex items-center justify-between gap-3 ${
                    m.matchedProduct
                      ? "border-emerald-200 bg-emerald-50/50"
                      : "border-rose-200 bg-rose-50/50"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500 font-mono truncate">
                      Input: &ldquo;{m.rawLine}&rdquo;
                    </p>
                    {m.matchedProduct ? (
                      <p className="font-bold text-slate-900 mt-0.5">
                        {m.matchedProduct.name} × {m.requestedQty} {m.matchedProduct.unit} ·{" "}
                        <span className="text-[#0071e3]">
                          {formatINR(m.matchedProduct.sellingPrice)}/{m.matchedProduct.unit}
                        </span>
                      </p>
                    ) : (
                      <p className="font-semibold text-rose-700 mt-0.5">
                        No close SKU found in connected catalogues
                      </p>
                    )}
                  </div>
                  {m.matchedProduct && (
                    <span className="rounded-full bg-white border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700 shrink-0">
                      {m.confidence}% match
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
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
