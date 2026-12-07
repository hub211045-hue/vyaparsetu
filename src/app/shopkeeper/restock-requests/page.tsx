"use client";

import React, { useEffect, useState } from "react";
import { PackagePlus, Plus, CheckCircle2 } from "lucide-react";
import { formatDate, formatINR } from "@/lib/utils";
import { useToast } from "@/components/ToastProvider";
import { Card, EmptyState, LoadingState, Modal, StatusBadge } from "@/components/ui";

interface RestockItem {
  id: string;
  requestNumber: string;
  customProductName?: string | null;
  unit: string;
  requestedQty: number;
  status: string;
  availableQty?: number | null;
  quotedUnitPrice?: number | null;
  wholesalerResponse?: string | null;
  createdAt: string;
  wholesaler: { id: string; businessName: string; city: string };
  product?: { id: string; name: string } | null;
}

interface AcceptedWholesaler {
  wholesaler: { id: string; businessName: string; city: string };
}

export default function ShopkeeperRestockRequestsPage() {
  const { pushToast } = useToast();
  const [requests, setRequests] = useState<RestockItem[]>([]);
  const [wholesalers, setWholesalers] = useState<AcceptedWholesaler[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [wholesalerId, setWholesalerId] = useState("");
  const [customProductName, setCustomProductName] = useState("");
  const [customDescription, setCustomDescription] = useState("");
  const [unit, setUnit] = useState("carton");
  const [requestedQty, setRequestedQty] = useState("5");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/shopkeeper/restock-requests").then((r) => r.json()),
      fetch("/api/shopkeeper/wholesalers").then((r) => r.json()),
    ])
      .then(([rr, wh]) => {
        if (!active) return;
        setRequests(rr.requests ?? []);
        const acc = (wh.connections ?? []).filter(
          (c: { status: string }) => c.status === "ACCEPTED"
        );
        setWholesalers(acc);
        if (acc.length > 0) setWholesalerId((prev) => prev || acc[0].wholesaler.id);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  async function submitRestock(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/shopkeeper/restock-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wholesalerId,
          customProductName,
          customDescription,
          unit,
          requestedQty: Number(requestedQty) || 1,
          notes,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Request failed");
      pushToast(`Restock inquiry ${json.request.requestNumber} sent!`, "success");
      setModalOpen(false);
      setCustomProductName("");
      setCustomDescription("");
      setNotes("");
      setReloadTick((t) => t + 1);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmQuote(rr: RestockItem) {
    const res = await fetch(`/api/shopkeeper/restock-requests/${rr.id}/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        quantity: rr.availableQty ?? rr.requestedQty,
        paymentMethod: "CREDIT",
      }),
    });
    const json = await res.json();
    if (res.ok) {
      pushToast(`Quote confirmed! Order ${json.order.orderNumber} created.`, "success");
      setReloadTick((t) => t + 1);
    } else {
      pushToast(json.error || "Confirmation failed", "error");
    }
  }

  if (loading) return <LoadingState label="Loading restock requests..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Stock &amp; Restock Inquiries</h1>
          <p className="text-sm text-slate-600">
            Request out-of-stock SKUs or unlisted items. Confirm wholesaler quotes directly into orders.
          </p>
        </div>
        {wholesalers.length > 0 && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0071e3] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
          >
            <Plus className="h-4 w-4" />
            New Restock Request
          </button>
        )}
      </div>

      {requests.length === 0 ? (
        <EmptyState
          icon={<PackagePlus className="h-6 w-6" />}
          title="No restock requests submitted"
          description="Send a requirement inquiry to any connected wholesaler when counter stock runs out."
        />
      ) : (
        <div className="space-y-3.5">
          {requests.map((r) => (
            <Card key={r.id} className="p-5 flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 flex-1 min-w-[240px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold font-mono text-slate-700">
                    {r.requestNumber}
                  </span>
                  <StatusBadge status={r.status} />
                  <span className="text-xs text-slate-400">{formatDate(r.createdAt)}</span>
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  {r.product?.name || r.customProductName}
                </h3>
                <p className="text-xs text-slate-600">
                  Wholesaler: <strong>{r.wholesaler.businessName}</strong> · Requested:{" "}
                  <strong>{r.requestedQty} {r.unit}</strong>
                </p>
                {r.quotedUnitPrice && (
                  <p className="rounded-lg bg-[#0071e3]/[0.08] border border-[#0071e3]/20 px-3 py-2 text-xs text-[#1d1d1f] mt-2">
                    <strong>Supplier Quote:</strong> {formatINR(r.quotedUnitPrice)} / {r.unit} (
                    Avail: {r.availableQty} {r.unit})
                    {r.wholesalerResponse ? ` — ${r.wholesalerResponse}` : ""}
                  </p>
                )}
              </div>

              {r.status === "QUOTED" && (
                <button
                  type="button"
                  onClick={() => confirmQuote(r)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors shrink-0"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Confirm &amp; Convert to Order
                </button>
              )}
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Send Stock Requirement Inquiry"
      >
        <form onSubmit={submitRestock} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Target Wholesaler *
            </label>
            <select
              value={wholesalerId}
              onChange={(e) => setWholesalerId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {wholesalers.map((w) => (
                <option key={w.wholesaler.id} value={w.wholesaler.id}>
                  {w.wholesaler.businessName} ({w.wholesaler.city})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Item / Brand Requested *
            </label>
            <input
              value={customProductName}
              onChange={(e) => setCustomProductName(e.target.value)}
              required
              placeholder="e.g. Haldiram Gujarati Mixture 1kg Bulk Pack"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Quantity Needed *
              </label>
              <input
                type="number"
                min="1"
                value={requestedQty}
                onChange={(e) => setRequestedQty(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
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
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Details / Urgent Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white"
            >
              {submitting ? "Sending..." : "Send Restock Inquiry"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
