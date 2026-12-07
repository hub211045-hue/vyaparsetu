"use client";

import React, { useEffect, useState } from "react";
import { Megaphone, CheckCircle2, XCircle } from "lucide-react";
import { formatDate, formatINR } from "@/lib/utils";
import { useToast } from "@/components/ToastProvider";
import { Card, EmptyState, LoadingState, StatusBadge } from "@/components/ui";

interface OfferRecipientRow {
  id: string;
  responseStatus: string;
  requestedQuantity?: number | null;
  offer: {
    id: string;
    title: string;
    description?: string | null;
    offerType: string;
    originalPrice?: number | null;
    offerPrice?: number | null;
    discountPercent?: number | null;
    minQuantity: number;
    validUntil: string;
    wholesaler: { id: string; businessName: string; city: string };
    product?: { id: string; name: string; unit: string; sellingPrice: number } | null;
  };
}

export default function ShopkeeperOffersPage() {
  const { pushToast } = useToast();
  const [offers, setOffers] = useState<OfferRecipientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, number>>({});
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    fetch("/api/shopkeeper/offers")
      .then((r) => r.json())
      .then((d) => {
        if (active) setOffers(d.offers ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  async function respond(offerId: string, responseStatus: "ACCEPTED" | "REJECTED", minQty: number) {
    const qty = qtyDrafts[offerId] ?? minQty;
    const res = await fetch(`/api/shopkeeper/offers/${offerId}/respond`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        responseStatus,
        requestedQuantity: qty,
        paymentMethod: "CREDIT",
      }),
    });
    const json = await res.json();
    if (res.ok) {
      pushToast(
        responseStatus === "ACCEPTED"
          ? `Offer claimed! Order ${json.order.orderNumber} placed.`
          : "Offer declined.",
        responseStatus === "ACCEPTED" ? "success" : "info"
      );
      setReloadTick((t) => t + 1);
    } else {
      pushToast(json.error || "Failed", "error");
    }
  }

  if (loading) return <LoadingState label="Loading wholesale schemes & offers..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Exclusive Offers &amp; Bulk Deals</h1>
        <p className="text-sm text-slate-600">
          Special schemes pushed by your connected distributors. Accepting converts directly into a wholesale order at the promo rate.
        </p>
      </div>

      {offers.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="h-6 w-6" />}
          title="No active offers from suppliers"
          description="When your wholesalers broadcast new schemes or bulk discounts, they appear here."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {offers.map((row) => {
            const o = row.offer;
            return (
              <Card key={row.id} className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={o.offerType} />
                      <StatusBadge status={row.responseStatus} />
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-2">{o.title}</h3>
                    <p className="text-xs text-slate-500">
                      By {o.wholesaler.businessName} ({o.wholesaler.city}) · Till{" "}
                      {formatDate(o.validUntil)}
                    </p>
                  </div>
                </div>

                {o.description && <p className="text-xs text-slate-600">{o.description}</p>}

                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex flex-wrap items-center gap-3 text-xs">
                  {o.offerPrice && (
                    <span className="text-sm font-extrabold text-[#0071e3]">
                      Deal Rate: {formatINR(o.offerPrice)}
                    </span>
                  )}
                  {o.originalPrice && (
                    <span className="text-slate-500 line-through">
                      {formatINR(o.originalPrice)}
                    </span>
                  )}
                  {o.discountPercent && (
                    <span className="font-bold text-amber-800">{o.discountPercent}% OFF</span>
                  )}
                  <span className="text-slate-700">Min Qty: {o.minQuantity}</span>
                </div>

                {row.responseStatus === "PENDING" && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="number"
                      min={o.minQuantity}
                      value={qtyDrafts[o.id] ?? o.minQuantity}
                      onChange={(e) =>
                        setQtyDrafts((prev) => ({
                          ...prev,
                          [o.id]: Math.max(o.minQuantity, Number(e.target.value) || o.minQuantity),
                        }))
                      }
                      className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() => respond(o.id, "ACCEPTED", o.minQuantity)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Accept &amp; Order Now
                    </button>
                    <button
                      type="button"
                      onClick={() => respond(o.id, "REJECTED", o.minQuantity)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Decline
                    </button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
