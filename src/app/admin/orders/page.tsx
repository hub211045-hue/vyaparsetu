"use client";

import React, { useEffect, useState } from "react";
import { Receipt, MapPin } from "lucide-react";
import { formatDate, formatINR } from "@/lib/utils";
import {
  OrderInvoiceModal,
  type InvoiceOrderData,
} from "@/components/OrderInvoiceModal";
import {
  OrderTrackingModal,
  type TrackableOrder,
} from "@/components/OrderTrackingModal";
import { Card, LoadingState, StatusBadge } from "@/components/ui";

type AdminOrder = InvoiceOrderData & TrackableOrder;

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("ALL");
  const [invoiceOrder, setInvoiceOrder] = useState<AdminOrder | null>(null);
  const [trackingOrder, setTrackingOrder] = useState<AdminOrder | null>(null);

  useEffect(() => {
    let active = true;
    const qs = filter === "ALL" ? "" : `?status=${filter}`;
    fetch(`/api/admin/orders${qs}`)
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
  }, [filter]);

  if (loading) return <LoadingState label="Loading platform orders..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Platform Orders Monitor</h1>
        <p className="text-sm text-slate-600">
          Audit wholesale–retail transactions, inspect GST invoices, and monitor shipment milestones.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {["ALL", "PENDING", "ACCEPTED", "PROCESSING", "DISPATCHED", "DELIVERED", "REJECTED"].map(
          (s) => (
            <button
              key={s}
              type="button"
              onClick={() => setFilter(s)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                filter === s
                  ? "bg-[#0071e3] text-white"
                  : "bg-white border border-slate-200 text-slate-700"
              }`}
            >
              {s}
            </button>
          )
        )}
      </div>

      <div className="space-y-3">
        {orders.map((ord) => (
          <Card key={ord.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold font-mono text-slate-900">
                  {ord.orderNumber}
                </span>
                <StatusBadge status={ord.status} />
                <StatusBadge status={ord.paymentStatus} />
                <span className="text-xs text-slate-500">{formatDate(ord.createdAt)}</span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                <strong>{ord.wholesaler?.businessName}</strong> →{" "}
                <strong>{ord.shopkeeper?.businessName}</strong> · {ord.items.length} line items
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-base font-extrabold text-[#0071e3] mr-2">
                {formatINR(ord.totalAmount)}
              </span>
              <button
                type="button"
                onClick={() => setInvoiceOrder(ord)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Receipt className="h-3.5 w-3.5 text-[#0071e3]" />
                Invoice
              </button>
              <button
                type="button"
                onClick={() => setTrackingOrder(ord)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <MapPin className="h-3.5 w-3.5 text-amber-600" />
                Track
              </button>
            </div>
          </Card>
        ))}
      </div>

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
