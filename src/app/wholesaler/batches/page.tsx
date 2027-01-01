"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  Layers,
  Megaphone,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { formatDate, formatINR } from "@/lib/utils";
import { useToast } from "@/components/ToastProvider";
import {
  Card,
  EmptyState,
  FormField,
  INPUT_CLASS,
  LoadingState,
  Modal,
  SELECT_CLASS,
  StatCard,
  StatusBadge,
} from "@/components/ui";

interface BatchRow {
  id: string;
  productId: string;
  batchNumber: string;
  mfgDate?: string | null;
  expiryDate?: string | null;
  quantityTotal: number;
  quantityRemaining: number;
  notes?: string | null;
  createdAt: string;
  status: "EXPIRED" | "EXPIRING_SOON" | "WATCH" | "FRESH" | "NO_EXPIRY";
  daysToExpiry: number | null;
  product: {
    id: string;
    name: string;
    brand: string;
    sku: string;
    unit: string;
    sellingPrice: number;
  };
}

interface SimpleProduct {
  id: string;
  name: string;
  brand: string;
  sku: string;
  unit: string;
  sellingPrice: number;
}

export default function WholesalerBatchesPage() {
  const { pushToast } = useToast();
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [products, setProducts] = useState<SimpleProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [productId, setProductId] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [mfgDate, setMfgDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [quantityTotal, setQuantityTotal] = useState("25");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/wholesaler/batches").then((r) => r.json()),
      fetch("/api/wholesaler/products").then((r) => r.json()),
    ])
      .then(([batchData, prodData]) => {
        if (!active) return;
        setBatches(batchData.batches ?? []);
        const prods: SimpleProduct[] = prodData.products ?? [];
        setProducts(prods);
        if (prods.length > 0 && !productId) {
          setProductId(prods[0].id);
        }
      })
      .catch(() => {
        if (active) pushToast("Failed to load FEFO batch register", "error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick, pushToast, productId]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!productId || !batchNumber.trim()) {
      pushToast("Select a product and enter a batch number", "error");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/wholesaler/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          batchNumber: batchNumber.trim(),
          mfgDate: mfgDate || undefined,
          expiryDate: expiryDate || undefined,
          quantityTotal: Number(quantityTotal) || 1,
          notes: notes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || "Failed to add stock batch", "error");
        return;
      }
      pushToast("Batch logged & master inventory credited", "success");
      setModalOpen(false);
      setBatchNumber("");
      setMfgDate("");
      setExpiryDate("");
      setQuantityTotal("25");
      setNotes("");
      setReloadTick((t) => t + 1);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(batch: BatchRow) {
    const res = await fetch(`/api/wholesaler/batches/${batch.id}`, {
      method: "DELETE",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      pushToast(data.error || "Failed to delete batch", "error");
      return;
    }
    pushToast(`Removed batch ${batch.batchNumber}`, "success");
    setReloadTick((t) => t + 1);
  }

  const activeBatches = batches.filter((b) => b.quantityRemaining > 0);
  const expiredCount = activeBatches.filter((b) => b.status === "EXPIRED").length;
  const expiringSoonCount = activeBatches.filter(
    (b) => b.status === "EXPIRING_SOON"
  ).length;
  const watchCount = activeBatches.filter((b) => b.status === "WATCH").length;
  const riskValue = activeBatches
    .filter((b) => b.status === "EXPIRED" || b.status === "EXPIRING_SOON")
    .reduce(
      (sum, b) => sum + b.quantityRemaining * Number(b.product.sellingPrice),
      0
    );

  const q = search.trim().toLowerCase();
  const filtered = batches.filter((b) => {
    if (filter !== "ALL" && b.status !== filter) return false;
    if (!q) return true;
    return (
      b.batchNumber.toLowerCase().includes(q) ||
      b.product.name.toLowerCase().includes(q) ||
      b.product.brand.toLowerCase().includes(q) ||
      b.product.sku.toLowerCase().includes(q)
    );
  });

  if (loading) return <LoadingState label="Loading FEFO batch register..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            FEFO Batch &amp; Expiry Inventory
          </h1>
          <p className="text-sm text-slate-600">
            Orders automatically deduct from the earliest-expiring active batch first.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          disabled={products.length === 0}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0071e3] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#005bb5] disabled:opacity-50 transition-colors"
        >
          <Plus className="h-4 w-4" />
          Add Stock Batch
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Active Batches"
          value={activeBatches.length}
          hint={`${batches.length} total recorded`}
          icon={<Layers className="h-5 w-5" />}
        />
        <StatCard
          label="Expiring <= 30 Days"
          value={expiringSoonCount}
          hint={watchCount > 0 ? `${watchCount} in 31-60d watch` : "Healthy shelf life"}
          tone={expiringSoonCount > 0 ? "amber" : "emerald"}
          icon={<CalendarClock className="h-5 w-5" />}
        />
        <StatCard
          label="Expired On Shelf"
          value={expiredCount}
          hint="Remove or write off stock"
          tone={expiredCount > 0 ? "rose" : "emerald"}
          icon={<AlertTriangle className="h-5 w-5" />}
        />
        <StatCard
          label="At-Risk Stock Value"
          value={formatINR(riskValue)}
          hint="Expired + <=30d inventory value"
          tone={riskValue > 0 ? "amber" : "default"}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "ALL", label: `All (${batches.length})` },
            { id: "EXPIRING_SOON", label: `Expiring <=30d (${expiringSoonCount})` },
            { id: "EXPIRED", label: `Expired (${expiredCount})` },
            { id: "WATCH", label: `Watch 31-60d (${watchCount})` },
            { id: "FRESH", label: "Fresh" },
            { id: "NO_EXPIRY", label: "No Expiry" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                filter === tab.id
                  ? "bg-slate-900 text-white"
                  : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search batch, SKU, product..."
            className={`${INPUT_CLASS} pl-9 py-2 text-xs`}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-7 w-7" />}
          title="No stock batches found"
          description="Log incoming factory lots with Mfg & Expiry dates so VyaparSetu deducts oldest stock first automatically."
          action={
            products.length > 0 ? (
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="rounded-xl bg-[#0071e3] px-4 py-2 text-sm font-semibold text-white hover:bg-[#005bb5]"
              >
                Add First Stock Batch
              </button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Product &amp; SKU</th>
                  <th className="px-4 py-3">Batch No.</th>
                  <th className="px-4 py-3">Mfg / Expiry</th>
                  <th className="px-4 py-3">Remaining Stock</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((batch) => (
                  <tr key={batch.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">
                        {batch.product.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {batch.product.brand} · SKU {batch.product.sku}
                      </p>
                      {batch.notes && (
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {batch.notes}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                      {batch.batchNumber}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>
                        Mfg: {batch.mfgDate ? formatDate(batch.mfgDate) : "—"}
                      </div>
                      <div className="font-medium text-slate-800">
                        Exp: {batch.expiryDate ? formatDate(batch.expiryDate) : "N/A"}
                        {batch.daysToExpiry !== null && (
                          <span
                            className={`ml-1.5 text-[11px] ${
                              batch.daysToExpiry <= 0
                                ? "text-rose-700 font-bold"
                                : batch.daysToExpiry <= 30
                                  ? "text-amber-700 font-semibold"
                                  : "text-slate-500"
                            }`}
                          >
                            (
                            {batch.daysToExpiry <= 0
                              ? `${Math.abs(batch.daysToExpiry)}d ago`
                              : `${batch.daysToExpiry}d left`}
                            )
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900 tabular-nums">
                        {batch.quantityRemaining} / {batch.quantityTotal}{" "}
                        <span className="text-xs font-normal text-slate-500">
                          {batch.product.unit}
                        </span>
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={batch.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        {(batch.status === "EXPIRING_SOON" ||
                          batch.status === "WATCH") &&
                          batch.quantityRemaining > 0 && (
                            <Link
                              href="/wholesaler/offers"
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                            >
                              <Megaphone className="h-3.5 w-3.5" />
                              Clearance Deal
                            </Link>
                          )}
                        <button
                          type="button"
                          onClick={() => handleDelete(batch)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700 transition-colors"
                          title="Delete empty or invalid batch"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Log New Stock Batch"
        subtitle="Adding a batch automatically increases your product's available inventory."
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <FormField label="Select Product">
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              required
              className={SELECT_CLASS}
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.brand} · {p.sku})
                </option>
              ))}
            </select>
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Batch Number">
              <input
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
                required
                placeholder="e.g. B-2026-12A"
                className={`${INPUT_CLASS} font-mono`}
              />
            </FormField>
            <FormField label="Received Quantity">
              <input
                type="number"
                min={1}
                value={quantityTotal}
                onChange={(e) => setQuantityTotal(e.target.value)}
                required
                className={INPUT_CLASS}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Manufacture Date (Optional)">
              <input
                type="date"
                value={mfgDate}
                onChange={(e) => setMfgDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>
            <FormField label="Expiry Date (Recommended for FEFO)">
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>
          </div>

          <FormField label="Godown / Lot Notes (Optional)">
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Rack B4, Pune Cold Godown"
              className={INPUT_CLASS}
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#0071e3] px-5 py-2 text-sm font-semibold text-white hover:bg-[#005bb5] disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Batch & Credit Stock"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
