"use client";

import React, { useEffect, useState } from "react";
import { MapPin, Plus } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import { useToast } from "@/components/ToastProvider";
import { Card, EmptyState, LoadingState, Modal, StatusBadge } from "@/components/ui";

interface VisitRow {
  id: string;
  visitDate: string;
  status: string;
  purpose: string;
  notes?: string | null;
  collectedOrderId?: string | null;
  salesRep: { id: string; fullName: string; territory?: string | null };
  shopkeeper: { id: string; businessName: string; city: string };
}

interface RepOpt {
  id: string;
  fullName: string;
}

interface ShopOpt {
  shopkeeper: { id: string; businessName: string; city: string };
}

interface ProdOpt {
  id: string;
  name: string;
  unit: string;
}

export default function WholesalerVisitsPage() {
  const { pushToast } = useToast();
  const [visits, setVisits] = useState<VisitRow[]>([]);
  const [reps, setReps] = useState<RepOpt[]>([]);
  const [shops, setShops] = useState<ShopOpt[]>([]);
  const [products, setProducts] = useState<ProdOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [salesRepId, setSalesRepId] = useState("");
  const [shopkeeperId, setShopkeeperId] = useState("");
  const [status, setStatus] = useState("COMPLETED");
  const [purpose, setPurpose] = useState("Weekly stock check & order collection");
  const [notes, setNotes] = useState("");
  const [collectProdId, setCollectProdId] = useState("");
  const [collectQty, setCollectQty] = useState("2");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/wholesaler/visits").then((r) => r.json()),
      fetch("/api/wholesaler/sales-reps").then((r) => r.json()),
      fetch("/api/wholesaler/shopkeepers").then((r) => r.json()),
      fetch("/api/wholesaler/products").then((r) => r.json()),
    ])
      .then(([v, r, s, p]) => {
        if (!active) return;
        setVisits(v.visits ?? []);
        const repList = r.salesReps ?? [];
        const accepted = (s.connections ?? []).filter(
          (c: { status: string }) => c.status === "ACCEPTED"
        );
        setReps(repList);
        setShops(accepted);
        setProducts(p.products ?? []);
        if (repList.length > 0) setSalesRepId(repList[0].id);
        if (accepted.length > 0) setShopkeeperId(accepted[0].shopkeeper.id);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  async function submitVisit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        salesRepId,
        shopkeeperId,
        status,
        purpose,
        notes,
      };
      if (collectProdId && Number(collectQty) > 0) {
        payload.collectOrderItems = [
          { productId: collectProdId, quantity: Number(collectQty) },
        ];
      }
      const res = await fetch("/api/wholesaler/visits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to log visit");
      pushToast(
        json.order
          ? `Visit logged & Sales Rep order ${json.order.orderNumber} created!`
          : "Shop visit logged successfully",
        "success"
      );
      setModalOpen(false);
      setNotes("");
      setCollectProdId("");
      setReloadTick((t) => t + 1);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", "error");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <LoadingState label="Loading shop visit logs..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Shop Visit Logs &amp; Field Orders</h1>
          <p className="text-sm text-slate-600">
            Track salesman store check-ins and optionally convert in-store stock checks directly into orders.
          </p>
        </div>
        {reps.length > 0 && shops.length > 0 && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0071e3] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
          >
            <Plus className="h-4 w-4" />
            Log Shop Visit
          </button>
        )}
      </div>

      {visits.length === 0 ? (
        <EmptyState
          icon={<MapPin className="h-6 w-6" />}
          title="No shop visits recorded"
          description="Log salesman field visits to maintain transparent customer follow-ups and collected orders."
        />
      ) : (
        <div className="space-y-3">
          {visits.map((v) => (
            <Card key={v.id} className="p-5 flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={v.status} />
                  {v.collectedOrderId && (
                    <span className="rounded-full bg-[#0071e3]/12 px-2.5 py-0.5 text-[10px] font-bold text-[#0071e3]">
                      Order Collected
                    </span>
                  )}
                  <span className="text-xs text-slate-500">{formatDateTime(v.visitDate)}</span>
                </div>
                <p className="text-sm font-bold text-slate-900">
                  {v.shopkeeper.businessName} ({v.shopkeeper.city})
                </p>
                <p className="text-xs text-[#0071e3] font-semibold">
                  Salesman: {v.salesRep.fullName}
                  {v.salesRep.territory ? ` · ${v.salesRep.territory}` : ""}
                </p>
                <p className="text-xs text-slate-700">{v.purpose}</p>
                {v.notes && <p className="text-xs text-slate-500">{v.notes}</p>}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Log Field Sales Visit"
        subtitle="Optionally log an instant field-collected order with this visit"
      >
        <form onSubmit={submitVisit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Sales Representative *
              </label>
              <select
                value={salesRepId}
                onChange={(e) => setSalesRepId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {reps.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Visited Shopkeeper *
              </label>
              <select
                value={shopkeeperId}
                onChange={(e) => setShopkeeperId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {shops.map((s) => (
                  <option key={s.shopkeeper.id} value={s.shopkeeper.id}>
                    {s.shopkeeper.businessName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Visit Outcome
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="COMPLETED">Completed</option>
                <option value="FOLLOW_UP_NEEDED">Follow-up Needed</option>
                <option value="SCHEDULED">Scheduled</option>
                <option value="MISSED">Shop Closed / Missed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Visit Purpose *
              </label>
              <input
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Visit Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="rounded-xl bg-[#0071e3]/[0.06] border border-[#0071e3]/20 p-3.5 space-y-2">
            <p className="text-xs font-bold text-[#0071e3]">
              Optional: Collect Order During Visit
            </p>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={collectProdId}
                onChange={(e) => setCollectProdId(e.target.value)}
                className="col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">-- No order collected --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                value={collectQty}
                onChange={(e) => setCollectQty(e.target.value)}
                placeholder="Qty"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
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
              {submitting ? "Saving..." : "Save Visit"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
