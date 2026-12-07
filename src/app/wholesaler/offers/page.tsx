"use client";

import React, { useEffect, useState } from "react";
import { Megaphone, Plus, Trash2, Power } from "lucide-react";
import { formatDate, formatINR } from "@/lib/utils";
import { useToast } from "@/components/ToastProvider";
import { Card, EmptyState, LoadingState, Modal, StatusBadge } from "@/components/ui";

interface OfferRow {
  id: string;
  title: string;
  description?: string | null;
  offerType: string;
  originalPrice?: number | null;
  offerPrice?: number | null;
  discountPercent?: number | null;
  minQuantity: number;
  validUntil: string;
  isActive: boolean;
  product?: { id: string; name: string; unit: string; sellingPrice: number } | null;
  recipients: Array<{
    id: string;
    responseStatus: string;
    requestedQuantity?: number | null;
    shopkeeper: { id: string; businessName: string };
  }>;
}

interface SimpleProduct {
  id: string;
  name: string;
  sellingPrice: number;
  unit: string;
}

export default function WholesalerOffersPage() {
  const { pushToast } = useToast();
  const [offers, setOffers] = useState<OfferRow[]>([]);
  const [products, setProducts] = useState<SimpleProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  // Create form
  const [title, setTitle] = useState("");
  const [offerType, setOfferType] = useState("DISCOUNT");
  const [productId, setProductId] = useState("");
  const [originalPrice, setOriginalPrice] = useState("");
  const [offerPrice, setOfferPrice] = useState("");
  const [discountPercent, setDiscountPercent] = useState("");
  const [minQuantity, setMinQuantity] = useState("2");
  const [validUntil, setValidUntil] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/wholesaler/offers").then((r) => r.json()),
      fetch("/api/wholesaler/products").then((r) => r.json()),
    ])
      .then(([off, prod]) => {
        if (!active) return;
        setOffers(off.offers ?? []);
        setProducts(prod.products ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  function openNewModal() {
    const in14Days = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    setValidUntil(in14Days);
    setModalOpen(true);
  }

  async function createOffer(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/wholesaler/offers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          offerType,
          productId: productId || undefined,
          originalPrice: originalPrice ? Number(originalPrice) : undefined,
          offerPrice: offerPrice ? Number(offerPrice) : undefined,
          discountPercent: discountPercent ? Number(discountPercent) : undefined,
          minQuantity: Number(minQuantity) || 1,
          validUntil,
          description: description || undefined,
          targetAllConnected: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to publish offer");
      pushToast("Promotional offer sent to connected shopkeepers!", "success");
      setModalOpen(false);
      setTitle("");
      setDescription("");
      setReloadTick((t) => t + 1);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleActive(id: string, current: boolean) {
    const res = await fetch(`/api/wholesaler/offers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !current }),
    });
    if (res.ok) {
      pushToast(current ? "Offer paused" : "Offer reactivated", "info");
      setReloadTick((t) => t + 1);
    }
  }

  async function removeOffer(id: string) {
    if (!confirm("Delete this promotional offer?")) return;
    const res = await fetch(`/api/wholesaler/offers/${id}`, { method: "DELETE" });
    if (res.ok) {
      pushToast("Offer deleted", "success");
      setReloadTick((t) => t + 1);
    }
  }

  if (loading) return <LoadingState label="Loading promotional offers..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Promotional Offers &amp; Schemes</h1>
          <p className="text-sm text-slate-600">
            Broadcast festival schemes, bulk deals, and clearance offers directly to connected stores.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewModal}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0071e3] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
        >
          <Plus className="h-4 w-4" />
          Publish New Offer
        </button>
      </div>

      {offers.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="h-6 w-6" />}
          title="No promotional offers yet"
          description="Create a wholesale deal to notify connected shopkeepers and convert claims straight into orders."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {offers.map((o) => {
            const acceptedCount = o.recipients.filter(
              (r) => r.responseStatus === "ACCEPTED"
            ).length;
            return (
              <Card key={o.id} className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={o.offerType} />
                      <StatusBadge status={o.isActive ? "ACTIVE" : "CANCELLED"} />
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-2">{o.title}</h3>
                    {o.product && (
                      <p className="text-xs text-[#0071e3] font-semibold mt-0.5">
                        SKU: {o.product.name}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleActive(o.id, o.isActive)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                      title="Toggle active status"
                    >
                      <Power className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeOffer(o.id)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:text-rose-600"
                      title="Delete offer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {o.description && (
                  <p className="text-xs text-slate-600">{o.description}</p>
                )}

                <div className="flex flex-wrap items-center gap-3 text-xs rounded-xl bg-amber-50/70 border border-amber-200 px-3 py-2">
                  {o.offerPrice && (
                    <span className="font-bold text-[#0071e3]">
                      Offer Rate: {formatINR(o.offerPrice)}
                    </span>
                  )}
                  {o.originalPrice && (
                    <span className="text-slate-500 line-through">
                      Was {formatINR(o.originalPrice)}
                    </span>
                  )}
                  {o.discountPercent && (
                    <span className="font-bold text-amber-800">
                      {o.discountPercent}% OFF
                    </span>
                  )}
                  <span className="text-slate-600">Min Qty: {o.minQuantity}</span>
                  <span className="ml-auto text-slate-500">
                    Valid till {formatDate(o.validUntil)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                  <span>Targeted: {o.recipients.length} connected stores</span>
                  <span className="font-semibold text-teal-700">
                    Accepted by {acceptedCount} store(s)
                  </span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Publish Wholesale Offer"
        subtitle="Automatically delivers in-app notifications to all accepted shopkeepers"
      >
        <form onSubmit={createOffer} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Offer Headline *
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="e.g. Festival Scheme: 10% Off on 5+ Rice Sacks"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Offer Type
              </label>
              <select
                value={offerType}
                onChange={(e) => setOfferType(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              >
                <option value="DISCOUNT">Discount Scheme</option>
                <option value="BULK_DEAL">Bulk Slab Deal</option>
                <option value="NEW_ARRIVAL">New Launch Promo</option>
                <option value="ANNOUNCEMENT">Announcement</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Linked Product (Optional)
              </label>
              <select
                value={productId}
                onChange={(e) => {
                  const pid = e.target.value;
                  setProductId(pid);
                  const found = products.find((p) => p.id === pid);
                  if (found) setOriginalPrice(String(found.sellingPrice));
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              >
                <option value="">-- Select Product --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatINR(p.sellingPrice)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Original Price (INR)
              </label>
              <input
                type="number"
                step="0.01"
                value={originalPrice}
                onChange={(e) => setOriginalPrice(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Promo Offer Price (INR)
              </label>
              <input
                type="number"
                step="0.01"
                value={offerPrice}
                onChange={(e) => setOfferPrice(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Discount %
              </label>
              <input
                type="number"
                step="0.1"
                value={discountPercent}
                onChange={(e) => setDiscountPercent(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Min Claim Qty
              </label>
              <input
                type="number"
                min="1"
                value={minQuantity}
                onChange={(e) => setMinQuantity(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Valid Until *
              </label>
              <input
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Scheme Terms / Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
            >
              {submitting ? "Publishing..." : "Send Offer to All Connected Stores"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
