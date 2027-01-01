"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  XCircle,
  Truck,
  PackageCheck,
  Receipt,
  MapPin,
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

type WholesalerOrder = InvoiceOrderData & TrackableOrder;

const STATUS_TABS = [
  "ALL",
  "PENDING",
  "ACCEPTED",
  "PROCESSING",
  "DISPATCHED",
  "DELIVERED",
  "REJECTED",
];

export default function WholesalerOrdersPage() {
  const { pushToast } = useToast();
  const [orders, setOrders] = useState<WholesalerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("ALL");
  const [reloadTick, setReloadTick] = useState(0);

  const [invoiceOrder, setInvoiceOrder] = useState<WholesalerOrder | null>(null);
  const [trackingOrder, setTrackingOrder] = useState<WholesalerOrder | null>(null);

  // Dispatch modal state
  const [dispatchOrder, setDispatchOrder] = useState<WholesalerOrder | null>(null);
  const [transporterName, setTransporterName] = useState("");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [driverPhone, setDriverPhone] = useState("");
  const [estimatedDeliveryDate, setEstimatedDeliveryDate] = useState("");
  const [deliveryNote, setDeliveryNote] = useState("");
  const [deliverModalOrder, setDeliverModalOrder] = useState<WholesalerOrder | null>(null);
  const [deliveryOtpInput, setDeliveryOtpInput] = useState("");
  const [deliverNoteInput, setDeliverNoteInput] = useState("Delivered and verified at shopkeeper counter.");
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    let active = true;
    const qs = filter === "ALL" ? "" : `?status=${filter}`;
    fetch(`/api/wholesaler/orders${qs}`)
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

  async function patchStatus(
    orderId: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) {
    setUpdating(true);
    try {
      const res = await fetch(`/api/wholesaler/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed");
      pushToast(successMsg, "success");
      setDispatchOrder(null);
      setDeliverModalOrder(null);
      setDeliveryOtpInput("");
      setReloadTick((t) => t + 1);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Action failed", "error");
    } finally {
      setUpdating(false);
    }
  }

  function submitDispatch(e: React.FormEvent) {
    e.preventDefault();
    if (!dispatchOrder) return;
    patchStatus(
      dispatchOrder.id,
      {
        status: "DISPATCHED",
        transporterName,
        vehicleNumber,
        driverPhone,
        estimatedDeliveryDate,
        deliveryNote,
      },
      "Order marked Dispatched with live tracking!"
    );
  }

  if (loading) return <LoadingState label="Loading wholesaler orders..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Orders, Invoices &amp; Dispatch</h1>
        <p className="text-sm text-slate-600">
          Accept pending orders, log packing/dispatch details, print GST invoices, and update live delivery tracking.
        </p>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((s) => (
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
        ))}
      </div>

      {orders.length === 0 ? (
        <EmptyState
          icon={<PackageCheck className="h-6 w-6" />}
          title="No orders in this filter"
          description="Incoming shopkeeper catalogue orders, offer claims, and sales-rep orders appear here."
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
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      {ord.source} · {ord.paymentMethod}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-800 mt-1">
                    Buyer: {ord.shopkeeper?.businessName}{" "}
                    <span className="font-normal text-slate-500">
                      ({ord.shopkeeper?.city}) · {formatDate(ord.createdAt)}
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

              {/* Line items preview */}
              <div className="flex flex-wrap gap-2 text-xs">
                {ord.items.map((it) => (
                  <span
                    key={it.id}
                    className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1 text-slate-700"
                  >
                    {it.productName} ×{" "}
                    <strong>
                      {it.quantity} {it.unit}
                    </strong>{" "}
                    ({formatINR(it.lineTotal)})
                  </span>
                ))}
              </div>

              {/* Action bar */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(ord)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Receipt className="h-3.5 w-3.5 text-[#0071e3]" />
                  View Invoice / Print
                </button>
                <button
                  type="button"
                  onClick={() => setTrackingOrder(ord)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <MapPin className="h-3.5 w-3.5 text-amber-600" />
                  Track Timeline ({ord.trackingEvents?.length ?? 0})
                </button>

                {ord.status === "PENDING" && (
                  <>
                    <button
                      type="button"
                      disabled={updating}
                      onClick={() =>
                        patchStatus(ord.id, { status: "ACCEPTED" }, "Order accepted!")
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0071e3] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Accept Order
                    </button>
                    <button
                      type="button"
                      disabled={updating}
                      onClick={() =>
                        patchStatus(
                          ord.id,
                          {
                            status: "REJECTED",
                            rejectionReason: "Unable to fulfill requested slot.",
                          },
                          "Order rejected"
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-50 border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </>
                )}

                {ord.status === "ACCEPTED" && (
                  <button
                    type="button"
                    disabled={updating}
                    onClick={() =>
                      patchStatus(
                        ord.id,
                        { status: "PROCESSING" },
                        "Order moved to Packing & Dispatch Prep"
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    Start Packing
                  </button>
                )}

                {(ord.status === "ACCEPTED" || ord.status === "PROCESSING") && (
                  <button
                    type="button"
                    onClick={() => {
                      setDispatchOrder(ord);
                      setTransporterName(ord.transporterName || "Local Express Tempo");
                      setVehicleNumber(ord.vehicleNumber || "");
                      setDriverPhone(ord.driverPhone || "");
                      setEstimatedDeliveryDate("");
                      setDeliveryNote("Loaded onto tempo and dispatched.");
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                  >
                    <Truck className="h-3.5 w-3.5" />
                    Dispatch Shipment
                  </button>
                )}

                {ord.status === "DISPATCHED" && (
                  <button
                    type="button"
                    disabled={updating}
                    onClick={() => {
                      if (ord.deliveryOtpRequired) {
                        setDeliverModalOrder(ord);
                        setDeliveryOtpInput("");
                      } else {
                        patchStatus(
                          ord.id,
                          {
                            status: "DELIVERED",
                            deliveryNote: "Delivered and acknowledged by shopkeeper.",
                          },
                          "Order marked Delivered!"
                        );
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0071e3] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#005bb5]"
                  >
                    {ord.deliveryOtpRequired ? "Verify Delivery OTP & Deliver" : "Mark Delivered"}
                  </button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Dispatch Modal */}
      <Modal
        open={Boolean(dispatchOrder)}
        onClose={() => setDispatchOrder(null)}
        title={`Dispatch Shipment · ${dispatchOrder?.orderNumber ?? ""}`}
        subtitle="Enter tempo/transporter tracking details shared directly with the shopkeeper"
      >
        <form onSubmit={submitDispatch} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Transporter / Carrier Name *
              </label>
              <input
                value={transporterName}
                onChange={(e) => setTransporterName(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Vehicle Number
              </label>
              <input
                value={vehicleNumber}
                onChange={(e) => setVehicleNumber(e.target.value)}
                placeholder="e.g. MP-09-TR-4421"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Driver Contact Phone
              </label>
              <input
                value={driverPhone}
                onChange={(e) => setDriverPhone(e.target.value)}
                placeholder="+91 98260 XXXXX"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Estimated Delivery Date
              </label>
              <input
                type="date"
                value={estimatedDeliveryDate}
                onChange={(e) => setEstimatedDeliveryDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Dispatch Note
              </label>
              <input
                value={deliveryNote}
                onChange={(e) => setDeliveryNote(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDispatchOrder(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={updating}
              className="rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
            >
              {updating ? "Updating..." : "Confirm Dispatch"}
            </button>
          </div>
        </form>
      </Modal>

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

      {/* Delivery OTP Verification Modal */}
      <Modal
        open={Boolean(deliverModalOrder)}
        onClose={() => setDeliverModalOrder(null)}
        title={`Confirm Delivery OTP · ${deliverModalOrder?.orderNumber ?? ""}`}
        subtitle="Ask the shopkeeper for their 4-digit delivery confirmation code shown on their Orders screen"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!deliverModalOrder) return;
            patchStatus(
              deliverModalOrder.id,
              {
                status: "DELIVERED",
                deliveryOtp: deliveryOtpInput.trim(),
                deliveryNote: deliverNoteInput,
              },
              "Delivery OTP verified & order marked Delivered!"
            );
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              4-Digit Shopkeeper Delivery OTP *
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={deliveryOtpInput}
              onChange={(e) => setDeliveryOtpInput(e.target.value.replace(/\D/g, ""))}
              placeholder="e.g. 4829"
              className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-center font-mono text-xl font-bold tracking-[0.35em] focus:border-[#0071e3] focus:outline-hidden"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Handover Note
            </label>
            <input
              value={deliverNoteInput}
              onChange={(e) => setDeliverNoteInput(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeliverModalOrder(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={updating}
              className="rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005bb5]"
            >
              {updating ? "Verifying..." : "Verify OTP & Complete Delivery"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
