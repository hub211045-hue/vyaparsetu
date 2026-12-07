"use client";

import React, { useEffect, useState } from "react";
import { Receipt, MapPin, RotateCcw, XCircle, ClipboardList } from "lucide-react";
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
import { Card, EmptyState, LoadingState, StatusBadge } from "@/components/ui";

type ShopOrder = InvoiceOrderData & TrackableOrder;

export default function ShopkeeperOrdersPage() {
  const { pushToast } = useToast();
  const [orders, setOrders] = useState<ShopOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("ALL");
  const [reloadTick, setReloadTick] = useState(0);

  const [invoiceOrder, setInvoiceOrder] = useState<ShopOrder | null>(null);
  const [trackingOrder, setTrackingOrder] = useState<ShopOrder | null>(null);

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
                    {it.productName} × <strong>{it.quantity} {it.unit}</strong> (
                    {formatINR(it.lineTotal)})
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(ord)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Receipt className="h-3.5 w-3.5 text-[#0071e3]" />
                  Invoice / Print PDF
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
    </div>
  );
}
