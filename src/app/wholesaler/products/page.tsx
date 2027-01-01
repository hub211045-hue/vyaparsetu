"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  Package,
  RefreshCw,
  Sparkles,
  Upload,
  Download,
} from "lucide-react";
import { formatINR } from "@/lib/utils";
import { useToast } from "@/components/ToastProvider";
import { ProductVisual } from "@/components/ProductVisual";
import { PerspectiveCard } from "@/components/motion/PerspectiveCard";
import { ProductQuickDrawer } from "@/components/ProductQuickDrawer";
import { Card, EmptyState, LoadingState, Modal } from "@/components/ui";

interface WholesalerProduct {
  id: string;
  name: string;
  brand: string;
  sku?: string | null;
  hsnCode?: string | null;
  gstRate?: number;
  schemeBuyQty?: number | null;
  schemeFreeQty?: number | null;
  imageUrl?: string | null;
  sellingPrice: number;
  mrp?: number | null;
  unit: string;
  minOrderQty: number;
  isNewArrival: boolean;
  isActive: boolean;
  category: { id: string; name: string };
  inventory?: {
    quantityAvailable: number;
    lowStockThreshold: number;
    isAvailable: boolean;
  } | null;
}

export default function WholesalerProductsPage() {
  const { pushToast } = useToast();
  const [products, setProducts] = useState<WholesalerProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({});
  const [reloadTick, setReloadTick] = useState(0);
  const [activeProduct, setActiveProduct] = useState<WholesalerProduct | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/wholesaler/products")
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        const list: WholesalerProduct[] = d.products ?? [];
        setProducts(list);
        const drafts: Record<string, string> = {};
        for (const p of list) {
          drafts[p.id] = String(p.inventory?.quantityAvailable ?? 0);
        }
        setStockDrafts(drafts);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  async function saveStock(productId: string) {
    const qty = Number(stockDrafts[productId] ?? 0);
    const res = await fetch(`/api/wholesaler/inventory/${productId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quantityAvailable: qty, isAvailable: qty > 0 }),
    });
    if (res.ok) {
      pushToast("Stock quantity updated", "success");
      setReloadTick((t) => t + 1);
    } else {
      pushToast("Failed to update stock", "error");
    }
  }

  async function deleteProduct(productId: string, name: string) {
    if (!confirm(`Delete "${name}" from your catalogue?`)) return;
    const res = await fetch(`/api/wholesaler/products/${productId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      pushToast("Product removed from catalogue", "success");
      setReloadTick((t) => t + 1);
    } else {
      pushToast("Failed to delete product", "error");
    }
  }

  function downloadCsvTemplate() {
    const sample = [
      "sku,name,brand,categoryName,hsnCode,gstRate,barcode,unit,sellingPrice,mrp,minOrderQty,quantityAvailable,lowStockThreshold,schemeBuyQty,schemeFreeQty",
      "KB-OIL-15L,Fortune Kachchi Ghani Mustard Oil 15L Tin,Fortune,Edible Oils,1514,5,8901491101837,tin,2180,2450,2,120,15,10,1",
      "KB-DAL-30K,Toor Dal Sortex Bold 30kg Sack,AgriPure,Pulses & Dal,0713,0,,sack,4250,4800,1,80,10,,",
    ].join("\n");
    const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "vyaparsetu-catalogue-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleBulkCsvImport(e: React.FormEvent) {
    e.preventDefault();
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      pushToast("Paste header row + at least 1 product CSV row", "error");
      return;
    }

    const parseCsvLine = (line: string) =>
      line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));

    const headers = parseCsvLine(lines[0]);
    const rows = lines.slice(1).map((line) => {
      const cols = parseCsvLine(line);
      const obj: Record<string, string | number | undefined> = {};
      headers.forEach((h, i) => {
        if (cols[i] !== undefined && cols[i] !== "") obj[h] = cols[i];
      });
      return obj;
    });

    setImporting(true);
    try {
      const res = await fetch("/api/wholesaler/products/bulk-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Import failed");
      pushToast(
        `Bulk CSV complete: ${json.createdCount} created, ${json.updatedCount} updated!`,
        "success"
      );
      setBulkOpen(false);
      setCsvText("");
      setReloadTick((t) => t + 1);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "CSV import failed", "error");
    } finally {
      setImporting(false);
    }
  }

  const filtered = products.filter((p) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.brand.toLowerCase().includes(q) ||
      (p.sku || "").toLowerCase().includes(q)
    );
  });

  if (loading) return <LoadingState label="Loading product catalogue..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Products &amp; Inventory</h1>
          <p className="text-sm text-slate-600">
            Manage private wholesale prices, MOQ rules, photos, and live warehouse stock ({products.length} SKUs).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setBulkOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
          >
            <Upload className="h-4 w-4 text-[#0071e3]" />
            Bulk CSV Import
          </button>
          <Link
            href="/wholesaler/products/new"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0071e3] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
          >
            <Plus className="h-4 w-4" />
            Add New Product
          </Link>
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search product name, brand, or SKU..."
          className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Package className="h-6 w-6" />}
          title="No products found"
          description="Add your first wholesale product with pack size, wholesale rate, and stock."
          action={
            <Link
              href="/wholesaler/products/new"
              className="rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white"
            >
              Add Product
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((p) => {
            const avail = p.inventory?.quantityAvailable ?? 0;
            const low = avail <= (p.inventory?.lowStockThreshold ?? 10);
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
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>{p.category.name}</span>
                      <span className={low ? "font-bold text-rose-600" : "font-semibold text-teal-700"}>
                        {avail} {p.unit} in stock
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 line-clamp-2 group-hover:text-[#0071e3] transition-colors">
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
                      MOQ: {p.minOrderQty} {p.unit}
                      {p.hsnCode ? ` · HSN ${p.hsnCode}` : ""}
                      {Number(p.gstRate ?? 0) > 0 ? ` · ${p.gstRate}% GST` : ""}
                      {p.schemeBuyQty && p.schemeFreeQty
                        ? ` · Buy ${p.schemeBuyQty} Get ${p.schemeFreeQty}`
                        : ""}{" "}
                      · {p.isActive ? "Active" : "Paused"}
                    </p>
                  </div>
                </button>

                <div className="border-t border-slate-100 bg-slate-50/70 p-3.5 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="0"
                      value={stockDrafts[p.id] ?? String(avail)}
                      onChange={(e) =>
                        setStockDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                      }
                      aria-label={`Stock quantity for ${p.name}`}
                      className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold focus:border-[#0071e3] focus:outline-hidden"
                    />
                    <button
                      type="button"
                      onClick={() => saveStock(p.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0071e3]/12 px-2.5 py-1.5 text-xs font-semibold text-[#0071e3] hover:bg-[#0071e3]/20"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Set Stock
                    </button>
                    <div className="ml-auto flex items-center gap-1.5">
                      <Link
                        href={`/wholesaler/products/${p.id}/edit`}
                        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:text-[#0071e3]"
                        aria-label={`Edit ${p.name}`}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => deleteProduct(p.id, p.name)}
                        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:text-rose-600"
                        aria-label={`Delete ${p.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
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
              }
            : null
        }
        open={Boolean(activeProduct)}
        onClose={() => setActiveProduct(null)}
        footer={
          activeProduct && (
            <div className="flex items-center gap-2.5">
              <input
                type="number"
                min="0"
                value={
                  stockDrafts[activeProduct.id] ??
                  String(activeProduct.inventory?.quantityAvailable ?? 0)
                }
                onChange={(e) =>
                  setStockDrafts((prev) => ({
                    ...prev,
                    [activeProduct.id]: e.target.value,
                  }))
                }
                className="w-24 rounded-xl border border-black/[0.12] bg-white px-3 py-2.5 text-sm font-bold text-[#1d1d1f]"
              />
              <button
                type="button"
                onClick={() => saveStock(activeProduct.id)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071e3]/12 px-4 py-2.5 text-xs font-bold text-[#0071e3] hover:bg-[#0071e3]/20 transition-colors"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Save Stock
              </button>
              <Link
                href={`/wholesaler/products/${activeProduct.id}/edit`}
                className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-[#0071e3] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#005bb5] transition-colors"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit SKU
              </Link>
            </div>
          )
        }
      />

      <Modal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Bulk CSV Catalogue &amp; Stock Import"
        subtitle="Upsert up to 500 SKUs (matches existing SKU code to update rate &amp; warehouse stock)"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleBulkCsvImport} className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 p-3">
            <span>Upload a `.csv` file or paste CSV rows below.</span>
            <button
              type="button"
              onClick={downloadCsvTemplate}
              className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-300 px-3 py-1.5 font-semibold text-[#0071e3] hover:bg-slate-100"
            >
              <Download className="h-3.5 w-3.5" />
              Download Sample CSV
            </button>
          </div>
          <input
            type="file"
            accept=".csv,.txt"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) setCsvText(await file.text());
            }}
            className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#0071e3]/10 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#0071e3]"
          />
          <textarea
            rows={7}
            required
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="sku,name,brand,categoryName,hsnCode,gstRate,barcode,unit,sellingPrice,mrp,minOrderQty,quantityAvailable,lowStockThreshold,schemeBuyQty,schemeFreeQty"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-[11px]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setBulkOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={importing}
              className="rounded-xl bg-[#0071e3] px-4 py-2 font-semibold text-white hover:bg-[#005bb5]"
            >
              {importing ? "Importing SKUs..." : "Run Bulk Import"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
