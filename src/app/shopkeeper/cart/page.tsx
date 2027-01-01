"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShoppingCart,
  Trash2,
  CheckCircle2,
  ArrowRight,
  MapPin,
  LocateFixed,
  Loader2,
  AlertTriangle,
  BookmarkPlus,
} from "lucide-react";
import {
  evaluateDeliveryServiceability,
  formatDistanceLabel,
  INDIAN_PINCODE_REGEX,
  sanitizePincodeInput,
  type WholesalerServiceArea,
} from "@/lib/location-utils";
import { formatINR } from "@/lib/utils";
import { useCart } from "@/components/CartProvider";
import { useToast } from "@/components/ToastProvider";
import { Card, EmptyState } from "@/components/ui";

interface StoreLocation {
  address: string;
  locality?: string | null;
  city: string;
  state: string;
  pincode: string;
  latitude?: number | null;
  longitude?: number | null;
}

interface DeliveryDraft {
  address: string;
  city: string;
  state: string;
  pincode: string;
  latitude?: number | null;
  longitude?: number | null;
}

export default function ShopkeeperCartPage() {
  const router = useRouter();
  const { groupedByWholesaler, updateQuantity, removeItem, clearWholesaler } = useCart();
  const { pushToast } = useToast();

  const [paymentMethods, setPaymentMethods] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [storeLocation, setStoreLocation] = useState<StoreLocation | null>(null);
  const [wholesalerMeta, setWholesalerMeta] = useState<Record<string, WholesalerServiceArea>>({});
  const [deliveryDrafts, setDeliveryDrafts] = useState<Record<string, DeliveryDraft>>({});
  const [detectingGpsFor, setDetectingGpsFor] = useState<string | null>(null);

  useEffect(() => {
    if (groupedByWholesaler.length === 0) return;
    let active = true;
    fetch("/api/shopkeeper/wholesalers")
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        if (d.shopkeeperLocation) {
          setStoreLocation(d.shopkeeperLocation);
        }
        const map: Record<string, WholesalerServiceArea> = {};
        for (const c of d.connections ?? []) {
          if (c.wholesaler?.id) {
            map[c.wholesaler.id] = c.wholesaler;
          }
        }
        setWholesalerMeta(map);
      })
      .catch(() => {
        // Non-blocking fallback
      });
    return () => {
      active = false;
    };
  }, [groupedByWholesaler.length]);

  function getActiveDraft(wholesalerId: string): DeliveryDraft {
    if (deliveryDrafts[wholesalerId]) return deliveryDrafts[wholesalerId];
    return {
      address: storeLocation?.address || "",
      city: storeLocation?.city || "",
      state: storeLocation?.state || "",
      pincode: storeLocation?.pincode || "",
      latitude: storeLocation?.latitude ?? null,
      longitude: storeLocation?.longitude ?? null,
    };
  }

  function updateDraft(wholesalerId: string, patch: Partial<DeliveryDraft>) {
    setDeliveryDrafts((prev) => ({
      ...prev,
      [wholesalerId]: { ...getActiveDraft(wholesalerId), ...patch },
    }));
  }

  async function lookupPinForOrder(wholesalerId: string, rawPin: string) {
    const clean = sanitizePincodeInput(rawPin);
    updateDraft(wholesalerId, { pincode: clean });
    if (!INDIAN_PINCODE_REGEX.test(clean)) return;
    try {
      const res = await fetch(`/api/location/pincode?code=${encodeURIComponent(clean)}`);
      const json = await res.json();
      if (res.ok && json.location) {
        updateDraft(wholesalerId, {
          pincode: json.location.pincode,
          city: json.location.city,
          state: json.location.state,
          latitude: json.location.latitude,
          longitude: json.location.longitude,
        });
      }
    } catch {
      // Non-fatal
    }
  }

  function detectGpsForOrder(wholesalerId: string) {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      pushToast("GPS is unavailable in this browser.", "error");
      return;
    }
    setDetectingGpsFor(wholesalerId);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch("/api/location/reverse", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
            }),
          });
          const json = await res.json();
          if (res.ok && json.location) {
            updateDraft(wholesalerId, {
              address: json.location.streetAddress || getActiveDraft(wholesalerId).address,
              city: json.location.city || getActiveDraft(wholesalerId).city,
              state: json.location.state || getActiveDraft(wholesalerId).state,
              pincode: json.location.pincode || getActiveDraft(wholesalerId).pincode,
              latitude: json.location.latitude,
              longitude: json.location.longitude,
            });
            pushToast("Delivery location updated from GPS!", "success");
          }
        } catch {
          pushToast("Could not resolve GPS address.", "error");
        } finally {
          setDetectingGpsFor(null);
        }
      },
      () => {
        setDetectingGpsFor(null);
        pushToast("Location permission denied.", "error");
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  }

  async function placeOrderForWholesaler(wholesalerId: string) {
    const group = groupedByWholesaler.find((g) => g.wholesalerId === wholesalerId);
    if (!group) return;

    const draft = getActiveDraft(wholesalerId);
    const formattedAddress = [draft.address, draft.city, draft.state]
      .filter(Boolean)
      .join(", ");
    const resolvedDeliveryAddress = formattedAddress
      ? `${formattedAddress}${draft.pincode ? ` - ${draft.pincode}` : ""}`
      : undefined;

    setSubmittingId(wholesalerId);
    try {
      const res = await fetch("/api/shopkeeper/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wholesalerId,
          paymentMethod: paymentMethods[wholesalerId] || "CREDIT",
          deliveryAddress: resolvedDeliveryAddress,
          notes: notes[wholesalerId] || undefined,
          items: group.items.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Order failed");
      clearWholesaler(wholesalerId);
      pushToast(`Order ${json.order.orderNumber} submitted to ${group.wholesalerName}!`, "success");
      router.push("/shopkeeper/orders");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to submit order", "error");
    } finally {
      setSubmittingId(null);
    }
  }

  async function saveCartGroupAsTemplate(wholesalerId: string) {
    const group = groupedByWholesaler.find((g) => g.wholesalerId === wholesalerId);
    if (!group || group.items.length === 0) return;
    const defaultName = `${group.wholesalerName} Weekly List`;
    const name = window.prompt("Name for this saved order list:", defaultName);
    if (!name || !name.trim()) return;
    try {
      const res = await fetch("/api/shopkeeper/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wholesalerId,
          name: name.trim(),
          items: group.items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save list");
      pushToast("Saved reusable order list! Access it under Saved Order Lists.", "success");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", "error");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Wholesale Order Cart</h1>
        <p className="text-sm text-slate-600">
          Orders are automatically grouped per wholesaler so private invoicing and dispatch tracking stay separate.
        </p>
      </div>

      {groupedByWholesaler.length === 0 ? (
        <EmptyState
          icon={<ShoppingCart className="h-6 w-6" />}
          title="Your wholesale order cart is empty"
          description="Browse your connected wholesalers' private catalogues to add bulk cartons and bags."
          action={
            <Link
              href="/shopkeeper/catalogue"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white"
            >
              Open Wholesale Catalogue
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {groupedByWholesaler.map((group) => (
            <Card key={group.wholesalerId} className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Supplier Order Group
                  </p>
                  <h2 className="text-lg font-bold text-slate-900">{group.wholesalerName}</h2>
                </div>
                <div className="text-right">
                  <p className="text-xl font-extrabold text-[#0071e3]">
                    {formatINR(group.subtotal)}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Taxable: {formatINR(group.taxableSubtotal)}
                    {group.gstTotal > 0 ? ` + GST ${formatINR(group.gstTotal)}` : ""}
                    {group.savingsTotal > 0 ? ` · Bulk Saved ${formatINR(group.savingsTotal)}` : ""}
                  </p>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {group.items.map((item) => (
                  <div
                    key={item.productId}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-slate-900">{item.name}</p>
                      <p className="text-slate-500">
                        {item.brand} · {formatINR(item.effectiveUnitPrice)} / {item.unit}
                        {item.appliedSlabMinQty ? (
                          <span className="ml-1.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                            Slab {item.appliedSlabMinQty}+ Applied
                          </span>
                        ) : null}
                        {item.freeQty > 0 ? (
                          <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            +{item.freeQty} Free Bonus
                          </span>
                        ) : null}
                        {Number(item.gstRate ?? 0) > 0 ? ` · +${item.gstRate}% GST` : ""}
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto pt-1 sm:pt-0">
                      <input
                        type="number"
                        min={item.minOrderQty}
                        value={item.quantity}
                        onChange={(e) =>
                          updateQuantity(
                            item.productId,
                            Number(e.target.value) || item.minOrderQty
                          )
                        }
                        className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
                      />
                      <span className="sm:w-24 text-right font-bold text-slate-900 tabular-nums">
                        {formatINR(item.lineTotal)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeItem(item.productId)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-100 pt-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={paymentMethods[group.wholesalerId] || "CREDIT"}
                    onChange={(e) =>
                      setPaymentMethods((p) => ({
                        ...p,
                        [group.wholesalerId]: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="CREDIT">Khata / Trade Credit</option>
                    <option value="UPI">UPI on Dispatch</option>
                    <option value="CASH">Cash on Delivery</option>
                    <option value="BANK_TRANSFER">NEFT / RTGS</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Delivery Instructions (Optional)
                  </label>
                  <input
                    value={notes[group.wholesalerId] || ""}
                    onChange={(e) =>
                      setNotes((p) => ({ ...p, [group.wholesalerId]: e.target.value }))
                    }
                    placeholder="Deliver before 11 AM..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Delivery Location & Pincode Check */}
              {(() => {
                const draft = getActiveDraft(group.wholesalerId);
                const supplierArea = wholesalerMeta[group.wholesalerId];
                const check = supplierArea
                  ? evaluateDeliveryServiceability(supplierArea, {
                      pincode: draft.pincode,
                      city: draft.city,
                      state: draft.state,
                      latitude: draft.latitude,
                      longitude: draft.longitude,
                    })
                  : null;
                const dist = formatDistanceLabel(check?.distanceKm);

                return (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                        <MapPin className="h-3.5 w-3.5 text-[#0071e3]" />
                        Delivery Location &amp; Pincode
                      </p>
                      <div className="flex items-center gap-2">
                        {check && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              check.serviceable
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                : "border-amber-200 bg-amber-50 text-amber-800"
                            }`}
                          >
                            {!check.serviceable && <AlertTriangle className="h-3 w-3" />}
                            {check.badgeLabel}
                            {dist ? ` · ${dist}` : ""}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => detectGpsForOrder(group.wholesalerId)}
                          disabled={detectingGpsFor === group.wholesalerId}
                          className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-[#0071e3] hover:border-[#0071e3] disabled:opacity-60"
                        >
                          {detectingGpsFor === group.wholesalerId ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <LocateFixed className="h-3 w-3" />
                          )}
                          Use GPS
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <input
                        value={draft.address}
                        onChange={(e) =>
                          updateDraft(group.wholesalerId, { address: e.target.value })
                        }
                        placeholder="Delivery street / godown address"
                        className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <input
                        value={draft.city}
                        onChange={(e) =>
                          updateDraft(group.wholesalerId, { city: e.target.value })
                        }
                        placeholder="City"
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={draft.pincode}
                        onChange={(e) => lookupPinForOrder(group.wholesalerId, e.target.value)}
                        placeholder="Pincode"
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                  </div>
                );
              })()}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => saveCartGroupAsTemplate(group.wholesalerId)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <BookmarkPlus className="h-3.5 w-3.5 text-[#0071e3]" />
                  Save as Order Template
                </button>
                <button
                  type="button"
                  disabled={submittingId === group.wholesalerId}
                  onClick={() => placeOrderForWholesaler(group.wholesalerId)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0071e3] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#005bb5] transition-colors disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {submittingId === group.wholesalerId
                    ? "Placing Order..."
                    : `Confirm Order (${formatINR(group.subtotal)})`}
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
