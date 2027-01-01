"use client";

import React, { useEffect, useState } from "react";
import {
  Barcode,
  CheckCircle2,
  ClipboardCheck,
  IndianRupee,
  KeyRound,
  MapPin,
  Navigation,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Store,
  Trash2,
  Truck,
} from "lucide-react";
import { formatDateTime, formatINR } from "@/lib/utils";
import { useToast } from "@/components/ToastProvider";
import { BarcodeScannerModal } from "@/components/BarcodeScannerModal";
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
  TEXTAREA_CLASS,
} from "@/components/ui";

interface AssignmentRow {
  id: string;
  visitDay?: string | null;
  shopkeeper: {
    id: string;
    businessName: string;
    address: string;
    locality?: string | null;
    city: string;
    state: string;
    pincode: string;
    phone?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  };
  khata: {
    outstandingBalance: number;
    paymentTermsDays: number;
  };
}

interface VisitRow {
  id: string;
  visitDate: string;
  status: string;
  purpose: string;
  notes?: string | null;
  distanceMeters?: number | null;
  collectionAmount?: number | null;
  collectionMode?: string | null;
  collectedOrderId?: string | null;
  shopkeeper: {
    id: string;
    businessName: string;
    city: string;
  };
}

interface DispatchedOrderRow {
  id: string;
  orderNumber: string;
  totalAmount: number;
  paymentMethod: string;
  dispatchedAt?: string | null;
  deliveryOtpRequired?: boolean;
  shopkeeper?: {
    id: string;
    businessName: string;
    city: string;
    phone?: string | null;
  };
  items?: Array<{
    id: string;
    productName: string;
    quantity: number;
    unit: string;
  }>;
}

interface RepProduct {
  id: string;
  name: string;
  brand: string;
  sku: string;
  barcode?: string | null;
  unit: string;
  sellingPrice: number;
  minOrderQty: number;
  inventory?: {
    quantityAvailable: number;
    isAvailable: boolean;
  } | null;
}

interface DashboardPayload {
  rep: {
    id: string;
    fullName: string;
    employeeCode?: string | null;
    territory?: string | null;
    phone: string;
  };
  wholesaler: {
    id: string;
    businessName: string;
    city: string;
    state: string;
    upiId?: string | null;
  };
  assignments: AssignmentRow[];
  visits: VisitRow[];
  dispatchedOrders: DispatchedOrderRow[];
  products: RepProduct[];
}

export default function SalesRepDashboardPage() {
  const { pushToast } = useToast();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);
  const [activeTab, setActiveTab] = useState<"BEAT" | "DELIVERIES" | "VISITS">(
    "BEAT"
  );

  // Visit / Spot Order / Collection Modal State
  const [visitShop, setVisitShop] = useState<AssignmentRow | null>(null);
  const [purpose, setPurpose] = useState("Routine Beat Order & Collection");
  const [visitStatus, setVisitStatus] = useState("COMPLETED");
  const [notes, setNotes] = useState("");
  const [visitLat, setVisitLat] = useState<number | null>(null);
  const [visitLng, setVisitLng] = useState<number | null>(null);
  const [gpsStatus, setGpsStatus] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("CREDIT");
  const [spotItems, setSpotItems] = useState<
    Array<{ product: RepProduct; quantity: number }>
  >([]);
  const [prodQuery, setProdQuery] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [collectionAmount, setCollectionAmount] = useState("");
  const [collectionMode, setCollectionMode] = useState("CASH");
  const [collectionRef, setCollectionRef] = useState("");
  const [submittingVisit, setSubmittingVisit] = useState(false);

  // Delivery OTP Modal
  const [deliverOrder, setDeliverOrder] = useState<DispatchedOrderRow | null>(
    null
  );
  const [deliveryOtp, setDeliveryOtp] = useState("");
  const [deliveryNote, setDeliveryNote] = useState("");
  const [delivering, setDelivering] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/sales-rep/dashboard")
      .then((r) => r.json())
      .then((payload) => {
        if (active) setData(payload);
      })
      .catch(() => {
        if (active) pushToast("Failed to load field rep dashboard", "error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick, pushToast]);

  function openVisitModal(assignment: AssignmentRow) {
    setVisitShop(assignment);
    setPurpose("Routine Beat Order & Collection");
    setVisitStatus("COMPLETED");
    setNotes("");
    setVisitLat(null);
    setVisitLng(null);
    setGpsStatus("");
    setPaymentMethod("CREDIT");
    setSpotItems([]);
    setProdQuery("");
    setCollectionAmount("");
    setCollectionMode("CASH");
    setCollectionRef("");
  }

  function captureGps() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsStatus("GPS unavailable on this browser");
      return;
    }
    setGpsStatus("Locating store coordinates...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setVisitLat(Number(pos.coords.latitude.toFixed(6)));
        setVisitLng(Number(pos.coords.longitude.toFixed(6)));
        setGpsStatus(
          `Locked (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`
        );
      },
      () => {
        setGpsStatus("GPS permission denied or timed out");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  function addSpotProduct(p: RepProduct) {
    setSpotItems((prev) => {
      const idx = prev.findIndex((i) => i.product.id === p.id);
      if (idx >= 0) {
        return prev.map((item, i) =>
          i === idx ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { product: p, quantity: Math.max(1, p.minOrderQty || 1) }];
    });
  }

  function handleBarcodeDetected(code: string) {
    if (!data) return;
    const trimmed = code.trim().toLowerCase();
    const matched = data.products.find(
      (p) =>
        (p.barcode && p.barcode.toLowerCase() === trimmed) ||
        p.sku.toLowerCase() === trimmed
    );
    if (!matched) {
      pushToast(`No product matching barcode/SKU "${code}" found`, "error");
      return;
    }
    addSpotProduct(matched);
    pushToast(`Added ${matched.name} to spot order`, "success");
  }

  async function submitVisit(e: React.FormEvent) {
    e.preventDefault();
    if (!visitShop) return;
    setSubmittingVisit(true);
    try {
      const res = await fetch("/api/sales-rep/visits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopkeeperId: visitShop.shopkeeper.id,
          purpose: purpose.trim(),
          status: visitStatus,
          notes: notes.trim() || undefined,
          visitLatitude: visitLat ?? undefined,
          visitLongitude: visitLng ?? undefined,
          paymentMethod,
          collectOrderItems:
            spotItems.length > 0
              ? spotItems.map((s) => ({
                  productId: s.product.id,
                  quantity: s.quantity,
                }))
              : undefined,
          collectionAmount: collectionAmount
            ? Number(collectionAmount)
            : undefined,
          collectionMode: collectionAmount ? collectionMode : undefined,
          collectionRef: collectionRef.trim() || undefined,
        }),
      });
      const out = await res.json();
      if (!res.ok) {
        pushToast(out.error || "Failed to log visit", "error");
        return;
      }
      const extras: string[] = [];
      if (out.collectedOrder) extras.push("Spot order placed");
      if (out.loggedSettlement) extras.push("Collection logged for Khata verify");
      pushToast(
        extras.length > 0
          ? `Visit saved (${extras.join(" & ")})!`
          : "Store visit check-in recorded!",
        "success"
      );
      setVisitShop(null);
      setReloadTick((t) => t + 1);
    } finally {
      setSubmittingVisit(false);
    }
  }

  async function submitDeliveryOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!deliverOrder) return;
    setDelivering(true);
    try {
      const res = await fetch(
        `/api/sales-rep/orders/${deliverOrder.id}/deliver`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            deliveryOtp: deliveryOtp.trim(),
            deliveryNote: deliveryNote.trim() || undefined,
          }),
        }
      );
      const out = await res.json();
      if (!res.ok) {
        pushToast(out.error || "Invalid Delivery OTP", "error");
        return;
      }
      pushToast(
        `Order ${deliverOrder.orderNumber} marked DELIVERED!`,
        "success"
      );
      setDeliverOrder(null);
      setDeliveryOtp("");
      setDeliveryNote("");
      setReloadTick((t) => t + 1);
    } finally {
      setDelivering(false);
    }
  }

  if (loading || !data) {
    return <LoadingState label="Loading your beat route & assigned shops..." />;
  }

  const totalCollected = data.visits.reduce(
    (s, v) => s + Number(v.collectionAmount ?? 0),
    0
  );
  const matchingProducts = data.products
    .filter((p) => {
      if (!prodQuery.trim()) return true;
      const q = prodQuery.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q))
      );
    })
    .slice(0, 12);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">
              Field Sales Rep Portal
            </h1>
            {data.rep.employeeCode && (
              <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs font-mono font-semibold text-indigo-700">
                {data.rep.employeeCode}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-600 mt-0.5">
            {data.rep.fullName} · Representing{" "}
            <span className="font-semibold text-slate-900">
              {data.wholesaler.businessName}
            </span>{" "}
            ({data.wholesaler.city})
            {data.rep.territory ? ` · Territory: ${data.rep.territory}` : ""}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Assigned Beat Shops"
          value={data.assignments.length}
          hint="Active retail accounts"
          icon={<Store className="h-5 w-5" />}
        />
        <StatCard
          label="Dispatched Deliveries"
          value={data.dispatchedOrders.length}
          hint="Require buyer OTP on handoff"
          tone={data.dispatchedOrders.length > 0 ? "amber" : "emerald"}
          icon={<Truck className="h-5 w-5" />}
        />
        <StatCard
          label="Recent Visits Logged"
          value={data.visits.length}
          icon={<ClipboardCheck className="h-5 w-5" />}
        />
        <StatCard
          label="Collections Reported"
          value={formatINR(totalCollected)}
          hint="Last 25 store visits"
          tone="emerald"
          icon={<IndianRupee className="h-5 w-5" />}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          {
            id: "BEAT" as const,
            label: `Assigned Beat Plan (${data.assignments.length})`,
          },
          {
            id: "DELIVERIES" as const,
            label: `Dispatched Deliveries (${data.dispatchedOrders.length})`,
          },
          {
            id: "VISITS" as const,
            label: `Visit & Collection Log (${data.visits.length})`,
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === tab.id
                ? "bg-slate-900 text-white"
                : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "BEAT" && (
        <>
          {data.assignments.length === 0 ? (
            <EmptyState
              icon={<Store className="h-7 w-7" />}
              title="No retail shops assigned yet"
              description="Ask your Wholesaler manager to assign retail stores to your beat route from Sales Team > Assign Shops."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.assignments.map((a) => (
                <Card
                  key={a.id}
                  className="p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold text-slate-900">
                          {a.shopkeeper.businessName}
                        </h3>
                        <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          {a.shopkeeper.address}, {a.shopkeeper.city} (
                          {a.shopkeeper.pincode})
                        </p>
                      </div>
                      {a.visitDay && (
                        <span className="rounded-full bg-[#0071e3]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#0071e3]">
                          {a.visitDay}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs">
                      <div>
                        <span className="text-slate-500">Khata Due:</span>{" "}
                        <span
                          className={`font-bold tabular-nums ${
                            a.khata.outstandingBalance > 0
                              ? "text-amber-700"
                              : "text-emerald-700"
                          }`}
                        >
                          {formatINR(a.khata.outstandingBalance)}
                        </span>
                        <span className="text-slate-400 ml-1">
                          (Net {a.khata.paymentTermsDays}d)
                        </span>
                      </div>
                      {a.shopkeeper.phone && (
                        <a
                          href={`tel:${a.shopkeeper.phone}`}
                          className="inline-flex items-center gap-1 font-semibold text-[#0071e3] hover:underline"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          {a.shopkeeper.phone}
                        </a>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openVisitModal(a)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0071e3] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
                  >
                    <Plus className="h-4 w-4" />
                    Check-In · Spot Order · Collect Khata
                  </button>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {activeTab === "DELIVERIES" && (
        <>
          {data.dispatchedOrders.length === 0 ? (
            <EmptyState
              icon={<Truck className="h-7 w-7" />}
              title="No pending dispatched deliveries"
              description="Orders marked Dispatched by your wholesaler appear here for on-site OTP delivery handoff."
            />
          ) : (
            <div className="space-y-4">
              {data.dispatchedOrders.map((ord) => (
                <Card
                  key={ord.id}
                  className="p-5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-mono text-base font-bold text-slate-900">
                        {ord.orderNumber}
                      </h3>
                      <StatusBadge status="DISPATCHED" />
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {ord.paymentMethod}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      Buyer:{" "}
                      <span className="font-semibold text-slate-900">
                        {ord.shopkeeper?.businessName || "Retail Store"}
                      </span>{" "}
                      ({ord.shopkeeper?.city || ""})
                      {ord.dispatchedAt
                        ? ` · Dispatched ${formatDateTime(ord.dispatchedAt)}`
                        : ""}
                    </p>
                    {ord.items && ord.items.length > 0 && (
                      <p className="text-xs text-slate-500">
                        {ord.items
                          .map((i) => `${i.productName} × ${i.quantity} ${i.unit}`)
                          .join(", ")}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-[11px] text-slate-500">Invoice Total</p>
                      <p className="text-lg font-extrabold text-slate-900 tabular-nums">
                        {formatINR(ord.totalAmount)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDeliverOrder(ord);
                        setDeliveryOtp("");
                        setDeliveryNote("");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <KeyRound className="h-4 w-4" />
                      Verify Buyer OTP
                    </button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {activeTab === "VISITS" && (
        <>
          {data.visits.length === 0 ? (
            <EmptyState
              icon={<ClipboardCheck className="h-7 w-7" />}
              title="No store visits logged yet"
              description="Open the Assigned Beat Plan tab to check into a store, punch spot orders, or record counter collections."
            />
          ) : (
            <div className="space-y-3">
              {data.visits.map((v) => (
                <Card key={v.id} className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900">
                          {v.shopkeeper.businessName}
                        </h3>
                        <StatusBadge status={v.status} />
                        {typeof v.distanceMeters === "number" && (
                          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                            GPS {v.distanceMeters}m from store
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        {v.purpose} · {formatDateTime(v.visitDate)}
                      </p>
                      {v.notes && (
                        <p className="mt-1 text-xs text-slate-500">{v.notes}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {v.collectedOrderId && (
                        <span className="rounded-lg bg-sky-50 border border-sky-200 px-2.5 py-1 font-semibold text-sky-800">
                          Spot Order Logged
                        </span>
                      )}
                      {v.collectionAmount && Number(v.collectionAmount) > 0 && (
                        <span className="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 font-bold text-emerald-800 tabular-nums">
                          +{formatINR(v.collectionAmount)} (
                          {v.collectionMode || "CASH"})
                        </span>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {/* Store Check-In / Spot Order / Collection Modal */}
      <Modal
        open={Boolean(visitShop)}
        onClose={() => setVisitShop(null)}
        title={
          visitShop
            ? `Store Check-In: ${visitShop.shopkeeper.businessName}`
            : "Store Check-In"
        }
        subtitle={
          visitShop
            ? `${visitShop.shopkeeper.city} · Khata Due: ${formatINR(visitShop.khata.outstandingBalance)}`
            : undefined
        }
        maxWidth="max-w-2xl"
      >
        <form onSubmit={submitVisit} className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs text-slate-700">
              <p className="font-semibold text-slate-900">
                GPS Store Verification (Optional)
              </p>
              <p className="text-slate-500">
                {gpsStatus || "Capture GPS coordinates to log distance from store"}
              </p>
            </div>
            <button
              type="button"
              onClick={captureGps}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              <Navigation className="h-3.5 w-3.5 text-[#0071e3]" />
              Capture GPS
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Visit Outcome / Status">
              <select
                value={visitStatus}
                onChange={(e) => setVisitStatus(e.target.value)}
                className={SELECT_CLASS}
              >
                <option value="COMPLETED">Completed Visit</option>
                <option value="FOLLOW_UP_NEEDED">Follow Up Needed</option>
                <option value="SCHEDULED">Scheduled</option>
                <option value="MISSED">Shop Closed / Missed</option>
              </select>
            </FormField>
            <FormField label="Visit Purpose">
              <input
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                required
                className={INPUT_CLASS}
              />
            </FormField>
          </div>

          {/* Spot Order Section */}
          <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <ShoppingBag className="h-4 w-4 text-[#0071e3]" />
                Punch Spot Order (Optional)
              </div>
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Barcode className="h-3.5 w-3.5 text-[#0071e3]" />
                Scan Barcode
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={prodQuery}
                onChange={(e) => setProdQuery(e.target.value)}
                placeholder="Search products by name, SKU, or barcode to add..."
                className={`${INPUT_CLASS} pl-9 py-2 text-xs`}
              />
            </div>

            {matchingProducts.length > 0 && (
              <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/50">
                {matchingProducts.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">
                        {p.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatINR(p.sellingPrice)} / {p.unit} · Stock:{" "}
                        {p.inventory?.quantityAvailable ?? 0}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => addSpotProduct(p)}
                      className="shrink-0 rounded-lg bg-[#0071e3] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#005bb5]"
                    >
                      + Add
                    </button>
                  </div>
                ))}
              </div>
            )}

            {spotItems.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <p className="text-xs font-bold text-slate-700">
                  Selected Spot Order Items ({spotItems.length})
                </p>
                {spotItems.map((entry, idx) => (
                  <div
                    key={entry.product.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-sky-50/70 px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-slate-900 truncate">
                      {entry.product.name} ({formatINR(entry.product.sellingPrice)})
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="number"
                        min={1}
                        value={entry.quantity}
                        onChange={(e) => {
                          const q = Math.max(1, Number(e.target.value) || 1);
                          setSpotItems((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, quantity: q } : x
                            )
                          );
                        }}
                        className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-center text-xs font-bold"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setSpotItems((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
                <FormField label="Spot Order Payment Terms">
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className={SELECT_CLASS}
                  >
                    <option value="CREDIT">Khata / Credit Terms</option>
                    <option value="UPI">UPI Collected</option>
                    <option value="CASH">Cash On Order</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                  </select>
                </FormField>
              </div>
            )}
          </div>

          {/* Khata Counter Collection Section */}
          <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
            <p className="text-sm font-bold text-slate-900">
              Counter Khata Collection (Optional)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <FormField label="Collected Amount (INR)">
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={collectionAmount}
                  onChange={(e) => setCollectionAmount(e.target.value)}
                  placeholder="0.00"
                  className={INPUT_CLASS}
                />
              </FormField>
              <FormField label="Collection Mode">
                <select
                  value={collectionMode}
                  onChange={(e) => setCollectionMode(e.target.value)}
                  className={SELECT_CLASS}
                >
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                </select>
              </FormField>
              <FormField label="Receipt / UTR Ref">
                <input
                  value={collectionRef}
                  onChange={(e) => setCollectionRef(e.target.value)}
                  placeholder="e.g. UTR or Slip #"
                  className={INPUT_CLASS}
                />
              </FormField>
            </div>
            <p className="text-[11px] text-slate-500">
              Submitted collections appear as Pending Settlement in your Wholesaler&apos;s Khata dashboard for final sign-off.
            </p>
          </div>

          <FormField label="Visit Notes (Optional)">
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Shelf observation, competitor rates, follow-up promises..."
              className={TEXTAREA_CLASS}
            />
          </FormField>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setVisitShop(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingVisit}
              className="rounded-xl bg-[#0071e3] px-5 py-2 text-xs font-semibold text-white hover:bg-[#005bb5] disabled:opacity-60"
            >
              {submittingVisit ? "Submitting..." : "Save Store Check-In"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delivery OTP Verification Modal */}
      <Modal
        open={Boolean(deliverOrder)}
        onClose={() => setDeliverOrder(null)}
        title={`Confirm Delivery: ${deliverOrder?.orderNumber || ""}`}
        subtitle={
          deliverOrder
            ? `Ask ${deliverOrder.shopkeeper?.businessName || "the retailer"} for their 4-digit Delivery PIN.`
            : undefined
        }
        maxWidth="max-w-md"
      >
        <form onSubmit={submitDeliveryOtp} className="space-y-4">
          <FormField label="Buyer 4-Digit Delivery OTP">
            <input
              value={deliveryOtp}
              onChange={(e) =>
                setDeliveryOtp(e.target.value.replace(/\D/g, "").slice(0, 4))
              }
              required
              minLength={4}
              maxLength={4}
              inputMode="numeric"
              placeholder="e.g. 4829"
              className={`${INPUT_CLASS} text-center font-mono text-2xl font-bold tracking-[0.45em]`}
            />
          </FormField>

          <FormField label="Proof of Delivery / Receiver Note (Optional)">
            <input
              value={deliveryNote}
              onChange={(e) => setDeliveryNote(e.target.value)}
              placeholder="e.g. Received by Ramesh at counter, 12 boxes OK"
              className={INPUT_CLASS}
            />
          </FormField>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeliverOrder(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={delivering || deliveryOtp.length !== 4}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              {delivering ? "Verifying..." : "Complete Delivery"}
            </button>
          </div>
        </form>
      </Modal>

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleBarcodeDetected}
      />
    </div>
  );
}
