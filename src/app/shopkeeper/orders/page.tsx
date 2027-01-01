"use client";

import React, { useEffect, useState } from "react";
import {
  Receipt,
  MapPin,
  RotateCcw,
  XCircle,
  ClipboardList,
  ShieldCheck,
  Undo2,
  BookmarkPlus,
} from "lucide-react";
import { formatDate, formatINR } from "@/lib/utils";
import { useToast } from "@/components/ToastProvider";
import {
  OrderInvoiceModal,
  type InvoiceOrderData,
} from "@/components/OrderInvoiceModal";
import {
  OrderTrackingModal,
  type TrackableOrder,
} from "@/components/OrderTrackingModal";
import { Card, EmptyState, LoadingState, Modal, StatusBadge } from "@/components/ui";

type ShopOrder = InvoiceOrderData & TrackableOrder;

export default function ShopkeeperOrdersPage() {
  const { pushToast } = useToast();
  const [orders, setOrders] = useState<ShopOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("ALL");
  const [reloadTick, setReloadTick] = useState(0);

  const [invoiceOrder, setInvoiceOrder] = useState<ShopOrder | null>(null);
  const [trackingOrder, setTrackingOrder] = useState<ShopOrder | null>(null);
  const [returnOrder, setReturnOrder] = useState<ShopOrder | null>(null);
  const [returnReason, setReturnReason] = useState<"DAMAGED" | "EXPIRED" | "WRONG_ITEM" | "SHORT_DELIVERY">("DAMAGED");
  const [returnNotes, setReturnNotes] = useState("");
  const [returnQtys, setReturnQtys] = useState<Record<string, number>>({});
  const [submittingReturn, setSubmittingReturn] = useState(false);

  useEffect(() => {
    let active = true;
    const qs = filter === "ALL" ? "" : `?status=${filter}`;
    fetch(`/api/shopkeeper/orders${qs}`)
      .then((r) => r.json())
      .then((d) => {
        if (active) setOrders(d.orders ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filter, reloadTick]);

  async function runOrderAction(orderId: string, action: "REORDER" | "CANCEL") {
    const res = await fetch(`/api/shopkeeper/orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const json = await res.json();
    if (res.ok) {
      pushToast(
        action === "REORDER"
          ? `Repeat order ${json.order.orderNumber} placed!`
          : "Order cancelled and stock released.",
        "success"
      );
      setReloadTick((t) => t + 1);
    } else {
      pushToast(json.error || "Action failed", "error");
    }
  }

  async function saveAsOrderTemplate(ord: ShopOrder) {
    const validItems = ord.items
      .filter((it) => Boolean((it as { productId?: string | null }).productId))
      .map((it) => ({
        productId: String((it as { productId?: string | null }).productId),
        quantity: it.quantity,
      }));
    if (validItems.length === 0) {
      pushToast("No catalogue SKUs in this order to save as template", "error");
      return;
    }
    const res = await fetch("/api/shopkeeper/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        wholesalerId: ord.wholesaler?.id,
        name: `${ord.wholesaler?.businessName || "Supplier"} List (${ord.orderNumber})`,
        items: validItems,
      }),
    });
    if (res.ok) {
      pushToast("Saved to Reusable Order Lists!", "success");
    } else {
      const json = await res.json();
      pushToast(json.error || "Failed to save list", "error");
    }
  }

  async function submitReturnClaim(e: React.FormEvent) {
    e.preventDefault();
    if (!returnOrder) return;
    const selected = returnOrder.items
      .map((it) => ({
        productId: (it as { productId?: string | null }).productId ?? undefined,
        productName: it.productName,
        unit: it.unit,
        quantity: Number(returnQtys[it.id] || 0),
        unitPrice: Number(it.unitPrice),
        gstRate: Number(it.gstRate ?? 0),
      }))
      .filter((x) => x.quantity > 0);
    if (selected.length === 0) {
      pushToast("Enter return quantity for at least 1 item", "error");
      return;
    }
    setSubmittingReturn(true);
    try {
      const res = await fetch("/api/shopkeeper/returns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: returnOrder.id,
          reason: returnReason,
          notes: returnNotes || undefined,
          items: selected,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Return claim failed");
      pushToast(`Claim ${json.returnRequest.returnNumber} submitted!`, "success");
      setReturnOrder(null);
      setReturnNotes("");
      setReloadTick((t) => t + 1);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", "error");
    } finally {
      setSubmittingReturn(false);
    }
  }

  if (loading) return <LoadingState label="Loading your wholesale orders..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">My Orders, Invoices &amp; Live Tracking</h1>
        <p className="text-sm text-slate-600">
          Track live delivery status from supplier godown to your counter, print GST invoices, or repeat previous orders in 1 click.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {["ALL", "PENDING", "ACCEPTED", "PROCESSING", "DISPATCHED", "DELIVERED", "CANCELLED"].map(
          (s) => (
            <button
              key={s}
              type="button"
              onClick={() => setFilter(s)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                filter === s
                  ? "bg-[#0071e3] text-white"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              {s}
            </button>
          )
        )}
      </div>

      {orders.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="h-6 w-6" />}
          title="No orders found"
          description="Orders placed from Wholesale Catalogue, Offers, or Restock Quotes appear here."
        />
      ) : (
        <div className="space-y-4">
          {orders.map((ord) => (
            <Card key={ord.id} className="p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold font-mono text-slate-900">
                      {ord.orderNumber}
                    </span>
                    <StatusBadge status={ord.status} />
                    <StatusBadge status={ord.paymentStatus} />
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                      {ord.source}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-800 mt-1">
                    Supplier: {ord.wholesaler?.businessName}{" "}
                    <span className="font-normal text-slate-500">
                      ({ord.wholesaler?.city}) · {formatDate(ord.createdAt)}
                    </span>
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-lg font-extrabold text-[#0071e3]">
                    {formatINR(ord.totalAmount)}
                  </p>
                  {ord.trackingNumber && (
                    <p className="text-[11px] font-mono text-slate-500">
                      TRK: {ord.trackingNumber}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                {ord.items.map((it) => (
                  <span
                    key={it.id}
                    className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1 text-slate-700"
                  >
                    {it.productName} × <strong>{it.quantity} {it.unit}</strong>
                    {it.freeQty && it.freeQty > 0 ? ` (+${it.freeQty} free)` : ""} (
                    {formatINR(it.lineTotal)})
                  </span>
                ))}
              </div>

              {ord.status === "DISPATCHED" && ord.deliveryOtp && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2 text-amber-900">
                    <ShieldCheck className="h-4 w-4 text-amber-700 shrink-0" />
                    <span>
                      Share this <strong>Delivery OTP</strong> only when the shipment arrives safely at your shop:
                    </span>
                  </div>
                  <span className="rounded-lg bg-white border border-amber-300 px-3 py-1 font-mono text-base font-extrabold tracking-widest text-amber-900">
                    {ord.deliveryOtp}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(ord)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Receipt className="h-3.5 w-3.5 text-[#0071e3]" />
                  GST Invoice / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setTrackingOrder(ord)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0071e3]/[0.08] border border-[#0071e3]/20 px-3 py-1.5 text-xs font-semibold text-[#0071e3] hover:bg-[#0071e3]/12"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#0071e3]" />
                  Track Delivery ({ord.trackingEvents?.length ?? 0} updates)
                </button>
                <button
                  type="button"
                  onClick={() => runOrderAction(ord.id, "REORDER")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  1-Click Reorder
                </button>
                <button
                  type="button"
                  onClick={() => saveAsOrderTemplate(ord)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <BookmarkPlus className="h-3.5 w-3.5 text-[#0071e3]" />
                  Save List
                </button>
                {ord.status === "DELIVERED" && (
                  <button
                    type="button"
                    onClick={() => {
                      setReturnOrder(ord);
                      setReturnQtys({});
                      setReturnReason("DAMAGED");
                      setReturnNotes("");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    Return / Damage Claim
                  </button>
                )}
                {ord.status === "PENDING" && (
                  <button
                    type="button"
                    onClick={() => runOrderAction(ord.id, "CANCEL")}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-50 border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Cancel Pending Order
                  </button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <OrderInvoiceModal
        order={invoiceOrder}
        open={Boolean(invoiceOrder)}
        onClose={() => setInvoiceOrder(null)}
      />
      <OrderTrackingModal
        order={trackingOrder}
        open={Boolean(trackingOrder)}
        onClose={() => setTrackingOrder(null)}
      />

      {/* Return / Damage Claim Modal */}
      <Modal
        open={Boolean(returnOrder)}
        onClose={() => setReturnOrder(null)}
        title={`Return / Damage Claim · ${returnOrder?.orderNumber ?? ""}`}
        subtitle="Wholesaler approval generates a Credit Note and reduces your Khata payable automatically"
      >
        {returnOrder && (
          <form onSubmit={submitReturnClaim} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Claim Reason
              </label>
              <select
                value={returnReason}
                onChange={(e) =>
                  setReturnReason(
                    e.target.value as "DAMAGED" | "EXPIRED" | "WRONG_ITEM" | "SHORT_DELIVERY"
                  )
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="DAMAGED">Damaged / Leaking Cartons</option>
                <option value="EXPIRED">Near-Expiry / Expired Stock</option>
                <option value="WRONG_ITEM">Wrong SKU / Variant Delivered</option>
                <option value="SHORT_DELIVERY">Short Quantity Received</option>
              </select>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 p-3 bg-slate-50">
              <p className="font-bold text-slate-800">Select Damaged / Returned Quantities:</p>
              {returnOrder.items.map((it) => (
                <div key={it.id} className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900 truncate">{it.productName}</p>
                    <p className="text-[11px] text-slate-500">
                      Delivered: {it.quantity} {it.unit} · {formatINR(it.unitPrice)}/{it.unit}
                    </p>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={it.quantity}
                    value={returnQtys[it.id] ?? 0}
                    onChange={(e) =>
                      setReturnQtys((prev) => ({
                        ...prev,
                        [it.id]: Math.max(0, Math.min(it.quantity, Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold"
                  />
                </div>
              ))}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Details / Batch Note
              </label>
              <textarea
                rows={2}
                value={returnNotes}
                onChange={(e) => setReturnNotes(e.target.value)}
                placeholder="Mention torn cartons, expiry date stamped, or missing units..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReturnOrder(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingReturn}
                className="rounded-xl bg-[#0071e3] px-4 py-2 font-semibold text-white hover:bg-[#005bb5]"
              >
                {submittingReturn ? "Submitting Claim..." : "Submit Claim to Wholesaler"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
