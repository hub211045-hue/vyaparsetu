"use client";

import React, { useEffect, useState } from "react";
import { PackagePlus, CheckCircle2, XCircle } from "lucide-react";
import { formatDate, formatINR } from "@/lib/utils";
import { useToast } from "@/components/ToastProvider";
import { Card, EmptyState, LoadingState, Modal, StatusBadge } from "@/components/ui";

interface RestockRow {
  id: string;
  requestNumber: string;
  customProductName?: string | null;
  customDescription?: string | null;
  unit: string;
  requestedQty: number;
  notes?: string | null;
  status: string;
  availableQty?: number | null;
  quotedUnitPrice?: number | null;
  wholesalerResponse?: string | null;
  createdAt: string;
  shopkeeper: { id: string; businessName: string; city: string; phone: string };
  product?: { id: string; name: string; brand: string; sellingPrice: number } | null;
}

export default function WholesalerRestockRequestsPage() {
  const { pushToast } = useToast();
  const [requests, setRequests] = useState<RestockRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  const [quoting, setQuoting] = useState<RestockRow | null>(null);
  const [availableQty, setAvailableQty] = useState("");
  const [quotedUnitPrice, setQuotedUnitPrice] = useState("");
  const [wholesalerResponse, setWholesalerResponse] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/wholesaler/restock-requests")
      .then((r) => r.json())
      .then((d) => {
        if (active) setRequests(d.requests ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  async function submitQuote(e: React.FormEvent) {
    e.preventDefault();
    if (!quoting) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/wholesaler/restock-requests/${quoting.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "QUOTE",
          availableQty: Number(availableQty),
          quotedUnitPrice: Number(quotedUnitPrice),
          wholesalerResponse,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Quote failed");
      pushToast("Price & stock quote sent to shopkeeper!", "success");
      setQuoting(null);
      setReloadTick((t) => t + 1);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function rejectRequest(id: string) {
    const res = await fetch(`/api/wholesaler/restock-requests/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "REJECT",
        wholesalerResponse: "Currently out of stock with factory.",
      }),
    });
    if (res.ok) {
      pushToast("Request marked unavailable", "info");
      setReloadTick((t) => t + 1);
    }
  }

  if (loading) return <LoadingState label="Loading restock inquiries..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Shopkeeper Restock Requests</h1>
        <p className="text-sm text-slate-600">
          Quote availability and special trade rates on shopkeeper out-of-stock or custom requests.
        </p>
      </div>

      {requests.length === 0 ? (
        <EmptyState
          icon={<PackagePlus className="h-6 w-6" />}
          title="No restock requests yet"
          description="When connected shopkeepers send urgent stock requirements or unlisted item queries, they arrive here."
        />
      ) : (
        <div className="space-y-3.5">
          {requests.map((r) => {
            const itemName = r.product?.name || r.customProductName || "Custom Item";
            return (
              <Card key={r.id} className="p-5 flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5 flex-1 min-w-[240px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold font-mono text-slate-700">
                      {r.requestNumber}
                    </span>
                    <StatusBadge status={r.status} />
                    <span className="text-xs text-slate-400">{formatDate(r.createdAt)}</span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{itemName}</h3>
                  <p className="text-xs text-slate-600">
                    Store: <strong>{r.shopkeeper.businessName}</strong> ({r.shopkeeper.city}) ·
                    Requested: <strong>{r.requestedQty} {r.unit}</strong>
                  </p>
                  {r.customDescription && (
                    <p className="text-xs text-slate-500">{r.customDescription}</p>
                  )}
                  {r.notes && (
                    <p className="text-xs text-slate-500 italic">Shopkeeper note: {r.notes}</p>
                  )}
                  {r.quotedUnitPrice && (
                    <p className="text-xs font-semibold text-[#0071e3] pt-1">
                      Your Quote: {formatINR(r.quotedUnitPrice)} / {r.unit} (Avail:{" "}
                      {r.availableQty} {r.unit}) — {r.wholesalerResponse}
                    </p>
                  )}
                </div>

                {r.status === "PENDING" && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setQuoting(r);
                        setAvailableQty(String(r.requestedQty));
                        setQuotedUnitPrice(
                          r.product?.sellingPrice ? String(r.product.sellingPrice) : ""
                        );
                        setWholesalerResponse("Available for dispatch within 24 hours.");
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#0071e3] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Send Quote
                    </button>
                    <button
                      type="button"
                      onClick={() => rejectRequest(r.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Unavailable
                    </button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(quoting)}
        onClose={() => setQuoting(null)}
        title={`Send Quote · ${quoting?.requestNumber ?? ""}`}
        subtitle={quoting?.product?.name || quoting?.customProductName || ""}
      >
        <form onSubmit={submitQuote} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Available Qty ({quoting?.unit}) *
              </label>
              <input
                type="number"
                min="1"
                value={availableQty}
                onChange={(e) => setAvailableQty(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Quoted Unit Price (INR) *
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                value={quotedUnitPrice}
                onChange={(e) => setQuotedUnitPrice(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Dispatch / Remarks Note
            </label>
            <input
              value={wholesalerResponse}
              onChange={(e) => setWholesalerResponse(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setQuoting(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
            >
              {submitting ? "Sending..." : "Send Price Quote"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
