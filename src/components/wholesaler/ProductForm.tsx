"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload, Save, ArrowLeft, Loader2 } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { CATALOG_GROUPS } from "@/lib/catalog-groups";
import { useToast } from "../ToastProvider";
import { ProductVisual } from "../ProductVisual";
import { Card } from "../ui";

interface CategoryOption {
  id: string;
  name: string;
}

export interface ProductInitialData {
  id: string;
  name: string;
  brand: string;
  categoryId: string;
  catalogGroup?: string | null;
  sku?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  sellingPrice: number;
  mrp?: number | null;
  unit: string;
  minOrderQty: number;
  isNewArrival: boolean;
  isActive: boolean;
  inventory?: {
    quantityAvailable: number;
    lowStockThreshold: number;
    isAvailable: boolean;
  } | null;
}

export function ProductForm({ initial }: { initial?: ProductInitialData }) {
  const router = useRouter();
  const { pushToast } = useToast();
  const isEdit = Boolean(initial?.id);

  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [name, setName] = useState(initial?.name ?? "");
  const [brand, setBrand] = useState(initial?.brand ?? "");
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? "");
  const [catalogGroup, setCatalogGroup] = useState(initial?.catalogGroup ?? "");
  const [sku, setSku] = useState(initial?.sku ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? "");
  const [sellingPrice, setSellingPrice] = useState(
    initial ? String(initial.sellingPrice) : ""
  );
  const [mrp, setMrp] = useState(initial?.mrp ? String(initial.mrp) : "");
  const [unit, setUnit] = useState(initial?.unit ?? "carton");
  const [minOrderQty, setMinOrderQty] = useState(
    String(initial?.minOrderQty ?? 1)
  );
  const [quantityAvailable, setQuantityAvailable] = useState(
    String(initial?.inventory?.quantityAvailable ?? 50)
  );
  const [lowStockThreshold, setLowStockThreshold] = useState(
    String(initial?.inventory?.lowStockThreshold ?? 10)
  );
  const [isNewArrival, setIsNewArrival] = useState(
    initial?.isNewArrival ?? false
  );
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest<{ categories?: CategoryOption[] }>("/api/categories").then((d) => {
      if (!active) return;
      const list = d.categories ?? [];
      setCategories(list);
      if (!initial?.categoryId && list.length > 0) {
        setCategoryId((prev) => prev || list[0].id);
      }
    });
    return () => {
      active = false;
    };
  }, [initial?.categoryId]);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const json = await apiRequest<{ url: string }>("/api/upload", {
        method: "POST",
        body: fd,
      });
      setImageUrl(json.url);
      pushToast("Product image uploaded", "success");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Upload failed", "error");
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name,
        brand,
        categoryId,
        catalogGroup: catalogGroup || undefined,
        sku: sku || undefined,
        description: description || undefined,
        imageUrl: imageUrl || undefined,
        sellingPrice: Number(sellingPrice),
        mrp: mrp ? Number(mrp) : undefined,
        unit,
        minOrderQty: Number(minOrderQty) || 1,
        quantityAvailable: Number(quantityAvailable) || 0,
        lowStockThreshold: Number(lowStockThreshold) || 10,
        isNewArrival,
        isActive,
      };

      const url = isEdit
        ? `/api/wholesaler/products/${initial!.id}`
        : "/api/wholesaler/products";
      await apiRequest(url, {
        method: isEdit ? "PATCH" : "POST",
        body: payload,
      });

      pushToast(
        isEdit ? "Product updated successfully" : "Product added to catalogue",
        "success"
      );
      router.push("/wholesaler/products");
      router.refresh();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => router.back()}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Catalogue
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Product Image</h2>
          <ProductVisual
            imageUrl={imageUrl}
            name={name || "Product preview"}
            brand={brand}
            className="h-52 w-full rounded-xl border border-slate-200"
          />

          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#0071e3] bg-[#0071e3]/[0.05] px-4 py-2.5 text-xs font-semibold text-[#0071e3] hover:bg-[#0071e3]/[0.08]">
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            <span>{uploading ? "Uploading..." : "Upload Product Photo"}</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileUpload}
            />
          </label>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Or Paste Image URL
            </label>
            <input
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="/products/rice-basmati.jpg"
              className="w-full rounded-xl border border-black/[0.12] px-3 py-2 text-xs focus:border-[#0071e3] focus:outline-hidden"
            />
          </div>
        </Card>

        <Card className="lg:col-span-2 p-5 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Product Name *
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="e.g. India Gate Classic Basmati Rice (25 kg)"
                className="w-full rounded-xl border border-black/[0.12] px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Brand / Company *
              </label>
              <input
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                required
                placeholder="e.g. India Gate, Amul, Parle"
                className="w-full rounded-xl border border-black/[0.12] px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                SKU Code (Optional)
              </label>
              <input
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="e.g. IG-BAS-25"
                className="w-full rounded-xl border border-black/[0.12] px-3 py-2 text-sm font-mono focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Category *
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                required
                className="w-full rounded-xl border border-black/[0.12] px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Public Product Group (Showcase)
              </label>
              <select
                value={catalogGroup}
                onChange={(e) => setCatalogGroup(e.target.value)}
                className="w-full rounded-xl border border-black/[0.12] px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              >
                <option value="">-- Select Showcase Group --</option>
                {CATALOG_GROUPS.map((g) => (
                  <option key={g.slug} value={g.slug}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Wholesale Price (INR) *
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                required
                className="w-full rounded-xl border border-black/[0.12] px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                MRP (INR, Optional)
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                value={mrp}
                onChange={(e) => setMrp(e.target.value)}
                className="w-full rounded-xl border border-black/[0.12] px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Pack Unit *
              </label>
              <input
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                required
                placeholder="sack / tin / carton / box / case"
                className="w-full rounded-xl border border-black/[0.12] px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Min Order Qty (MOQ) *
              </label>
              <input
                type="number"
                min="1"
                value={minOrderQty}
                onChange={(e) => setMinOrderQty(e.target.value)}
                required
                className="w-full rounded-xl border border-black/[0.12] px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Available Stock Quantity *
              </label>
              <input
                type="number"
                min="0"
                value={quantityAvailable}
                onChange={(e) => setQuantityAvailable(e.target.value)}
                required
                className="w-full rounded-xl border border-black/[0.12] px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Low Stock Alert Threshold
              </label>
              <input
                type="number"
                min="0"
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className="w-full rounded-xl border border-black/[0.12] px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Product Description
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Pack size, margin details, shelf life, carton breakdown..."
                className="w-full rounded-xl border border-black/[0.12] px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-2">
            <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isNewArrival}
                onChange={(e) => setIsNewArrival(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#0071e3]"
              />
              Mark as New Arrival (Notifies connected shopkeepers)
            </label>
            <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#0071e3]"
              />
              Active in Catalogue
            </label>
          </div>

          <div className="flex justify-end pt-3 border-t border-slate-100">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0071e3] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#005bb5] disabled:opacity-60 transition-colors"
            >
              <Save className="h-4 w-4" />
              {saving
                ? "Saving Product..."
                : isEdit
                  ? "Update Product"
                  : "Publish Product"}
            </button>
          </div>
        </Card>
      </div>
    </form>
  );
}
