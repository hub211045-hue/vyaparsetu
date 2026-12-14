"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Check,
  UserPlus,
  Star,
  ArrowRight,
  MapPin,
  Search,
  LocateFixed,
  Loader2,
  Truck,
} from "lucide-react";
import {
  INDIAN_PINCODE_REGEX,
  sanitizePincodeInput,
  type DeliveryServiceabilityResult,
} from "@/lib/location-utils";
import { useToast } from "@/components/ToastProvider";
import { LocationBadgeRow } from "@/components/location/LocationBadgeRow";
import { Card, EmptyState, LoadingState, Modal, StatusBadge } from "@/components/ui";

interface StoreLocation {
  address: string;
  locality?: string | null;
  city: string;
  state: string;
  pincode: string;
  latitude?: number | null;
  longitude?: number | null;
}

interface WholesalerCard {
  id: string;
  businessName: string;
  address?: string | null;
  locality?: string | null;
  city: string;
  state: string;
  pincode: string;
  latitude?: number | null;
  longitude?: number | null;
  deliveryRadiusKm?: number | null;
  serviceablePincodes?: string[];
  phone: string;
  description?: string | null;
  verificationStatus: string;
  _count: { products: number };
  reviewsReceived: Array<{ rating: number }>;
  serviceability?: DeliveryServiceabilityResult;
}

interface ConnRow {
  id: string;
  status: string;
  initiatedBy: string;
  wholesaler: WholesalerCard;
  serviceability?: DeliveryServiceabilityResult;
}

export default function ShopkeeperWholesalersPage() {
  const { pushToast } = useToast();
  const [storeLocation, setStoreLocation] = useState<StoreLocation | null>(null);
  const [connections, setConnections] = useState<ConnRow[]>([]);
  const [discoverable, setDiscoverable] = useState<WholesalerCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  const [searchQuery, setSearchQuery] = useState("");
  const [cityFilter, setCityFilter] = useState("ALL");
  const [pincodeFilter, setPincodeFilter] = useState("");
  const [gpsOverride, setGpsOverride] = useState<{
    latitude: number;
    longitude: number;
    label: string;
  } | null>(null);
  const [detectingGps, setDetectingGps] = useState(false);
  const [serviceableOnly, setServiceableOnly] = useState(false);

  const [reviewTarget, setReviewTarget] = useState<WholesalerCard | null>(null);
  const [rating, setRating] = useState("5");
  const [comment, setComment] = useState("");

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (INDIAN_PINCODE_REGEX.test(pincodeFilter)) {
      params.set("pincode", pincodeFilter);
    }
    if (gpsOverride) {
      params.set("lat", String(gpsOverride.latitude));
      params.set("lng", String(gpsOverride.longitude));
    }
    const qs = params.toString() ? `?${params.toString()}` : "";

    fetch(`/api/shopkeeper/wholesalers${qs}`)
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        setStoreLocation(d.shopkeeperLocation ?? null);
        setConnections(d.connections ?? []);
        setDiscoverable(d.discoverableWholesalers ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick, pincodeFilter, gpsOverride]);

  const handleUseMyGps = useCallback(() => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      pushToast("GPS is unavailable in this browser.", "error");
      return;
    }
    setDetectingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const latitude = Math.round(pos.coords.latitude * 1_000_000) / 1_000_000;
        const longitude = Math.round(pos.coords.longitude * 1_000_000) / 1_000_000;
        try {
          const res = await fetch("/api/location/reverse", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ latitude, longitude }),
          });
          const json = await res.json();
          const detectedPin = json?.location?.pincode || "";
          const label =
            [json?.location?.locality, json?.location?.city, detectedPin]
              .filter(Boolean)
              .join(", ") || "Current GPS Pin";
          if (INDIAN_PINCODE_REGEX.test(detectedPin)) {
            setPincodeFilter(detectedPin);
          }
          setGpsOverride({ latitude, longitude, label });
          pushToast(`Sorted suppliers nearest to ${label}`, "success");
        } catch {
          setGpsOverride({ latitude, longitude, label: "Current GPS Pin" });
        } finally {
          setDetectingGps(false);
        }
      },
      () => {
        setDetectingGps(false);
        pushToast("Could not get GPS location. Try entering your 6-digit pincode.", "error");
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  }, [pushToast]);

  const availableCities = useMemo(() => {
    const cities = new Set<string>();
    connections.forEach((c) => c.wholesaler.city && cities.add(c.wholesaler.city));
    discoverable.forEach((w) => w.city && cities.add(w.city));
    return Array.from(cities).sort();
  }, [connections, discoverable]);

  const activeOrigin = useMemo(
    () =>
      gpsOverride
        ? {
            label: gpsOverride.label,
            latitude: gpsOverride.latitude,
            longitude: gpsOverride.longitude,
            pincode: pincodeFilter || storeLocation?.pincode,
            city: storeLocation?.city,
          }
        : storeLocation,
    [gpsOverride, pincodeFilter, storeLocation]
  );

  const matchesFilter = useCallback(
    (w: WholesalerCard, serv?: DeliveryServiceabilityResult) => {
      if (serviceableOnly && serv && !serv.serviceable) return false;
      if (cityFilter !== "ALL" && w.city.toLowerCase() !== cityFilter.toLowerCase()) {
        return false;
      }
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        w.businessName.toLowerCase().includes(q) ||
        w.city.toLowerCase().includes(q) ||
        (w.locality ?? "").toLowerCase().includes(q) ||
        w.pincode.includes(q)
      );
    },
    [cityFilter, searchQuery, serviceableOnly]
  );

  const filteredConnections = useMemo(
    () => connections.filter((c) => matchesFilter(c.wholesaler, c.serviceability)),
    [connections, matchesFilter]
  );

  const filteredDiscoverable = useMemo(
    () => discoverable.filter((w) => matchesFilter(w, w.serviceability)),
    [discoverable, matchesFilter]
  );

  async function requestConnection(targetBusinessId: string) {
    const res = await fetch("/api/shopkeeper/wholesalers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetBusinessId }),
    });
    const json = await res.json();
    if (res.ok) {
      pushToast("Connection request sent to wholesaler!", "success");
      setReloadTick((t) => t + 1);
    } else {
      pushToast(json.error || "Request failed", "error");
    }
  }

  async function respondInvite(connectionId: string, status: "ACCEPTED" | "REJECTED") {
    const res = await fetch("/api/shopkeeper/wholesalers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ connectionId, status }),
    });
    if (res.ok) {
      pushToast(`Invite ${status.toLowerCase()}!`, "success");
      setReloadTick((t) => t + 1);
    }
  }

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewTarget) return;
    const res = await fetch("/api/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        businessId: reviewTarget.id,
        rating: Number(rating),
        comment,
      }),
    });
    if (res.ok) {
      pushToast("Supplier rating saved!", "success");
      setReviewTarget(null);
      setComment("");
      setReloadTick((t) => t + 1);
    }
  }

  function avgRating(reviews: Array<{ rating: number }>) {
    if (!reviews.length) return "New";
    const avg = reviews.reduce((a, b) => a + b.rating, 0) / reviews.length;
    return `${avg.toFixed(1)} (${reviews.length})`;
  }

  if (loading) return <LoadingState label="Loading wholesaler directory..." />;

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Wholesalers &amp; Supplier Directory</h1>
            <p className="text-sm text-slate-600">
              Find nearby verified FMCG distributors, check pincode delivery zones, and unlock B2B pricing.
            </p>
          </div>
          {storeLocation && (
            <Link
              href="/shopkeeper/settings"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-black/[0.08] px-3 py-2 text-xs font-medium text-[#424245] hover:border-[#0071e3] transition-colors"
            >
              <MapPin className="h-3.5 w-3.5 text-[#0071e3]" />
              <span>
                Store:{" "}
                <strong>
                  {[storeLocation.locality, storeLocation.city].filter(Boolean).join(", ")} ·{" "}
                  {storeLocation.pincode}
                </strong>
              </span>
            </Link>
          )}
        </div>

        {/* Location, Pincode & Nearby Filter Bar */}
        <Card className="p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-4 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search distributor, mandi, or pincode..."
                className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs focus:border-[#0071e3] focus:outline-hidden"
              />
            </div>

            <div className="md:col-span-3 flex gap-1.5">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pincodeFilter}
                onChange={(e) => setPincodeFilter(sanitizePincodeInput(e.target.value))}
                placeholder={`Check PIN (${storeLocation?.pincode || "452001"})`}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono focus:border-[#0071e3] focus:outline-hidden"
              />
              {(pincodeFilter || gpsOverride) && (
                <button
                  type="button"
                  onClick={() => {
                    setPincodeFilter("");
                    setGpsOverride(null);
                  }}
                  className="rounded-xl border border-slate-200 px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="md:col-span-2">
              <select
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-[#0071e3] focus:outline-hidden"
              >
                <option value="ALL">All Cities</option>
                {availableCities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleUseMyGps}
                disabled={detectingGps}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#0071e3]/25 bg-[#0071e3]/[0.07] px-3 py-2 text-xs font-semibold text-[#0071e3] hover:bg-[#0071e3]/[0.14] disabled:opacity-60"
              >
                {detectingGps ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LocateFixed className="h-3.5 w-3.5" />
                )}
                {detectingGps ? "Locating..." : "Nearby GPS"}
              </button>

              <button
                type="button"
                onClick={() => setServiceableOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  serviceableOnly
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Truck className="h-3.5 w-3.5" />
                Delivers Here
              </button>
            </div>
          </div>
        </Card>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900">
          My Wholesale Connections ({filteredConnections.length})
        </h2>
        {filteredConnections.length === 0 ? (
          <EmptyState
            icon={<Building2 className="h-6 w-6" />}
            title={
              connections.length === 0
                ? "No connected wholesalers yet"
                : "No connected wholesalers match your location filter"
            }
            description={
              connections.length === 0
                ? "Request access from any verified distributor below to browse their private catalogue."
                : "Try clearing city, pincode, or 'Delivers Here' filter above."
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredConnections.map((c) => (
              <Card key={c.id} className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {c.wholesaler.businessName}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Ph: {c.wholesaler.phone} · {c.wholesaler._count.products} SKUs · Rating:{" "}
                      <span className="font-semibold text-amber-700">
                        {avgRating(c.wholesaler.reviewsReceived)}
                      </span>
                    </p>
                  </div>
                  <StatusBadge status={c.status} />
                </div>

                <LocationBadgeRow
                  location={{
                    label: c.wholesaler.businessName,
                    address: c.wholesaler.address,
                    locality: c.wholesaler.locality,
                    city: c.wholesaler.city,
                    state: c.wholesaler.state,
                    pincode: c.wholesaler.pincode,
                    latitude: c.wholesaler.latitude,
                    longitude: c.wholesaler.longitude,
                  }}
                  originLocation={activeOrigin}
                  serviceability={c.serviceability}
                />

                {c.wholesaler.description && (
                  <p className="text-xs text-slate-600 line-clamp-2">
                    {c.wholesaler.description}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {c.status === "ACCEPTED" && (
                    <>
                      <Link
                        href={`/shopkeeper/catalogue?wholesalerId=${c.wholesaler.id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0071e3] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
                      >
                        Open Private Catalogue
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setReviewTarget(c.wholesaler)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Star className="h-3.5 w-3.5 text-amber-500" />
                        Rate Supplier
                      </button>
                    </>
                  )}
                  {c.status === "PENDING" && c.initiatedBy === "WHOLESALER" && (
                    <button
                      type="button"
                      onClick={() => respondInvite(c.id, "ACCEPTED")}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0071e3] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Accept Invite
                    </button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {discoverable.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900">
              Verified Distributors Available to Connect ({filteredDiscoverable.length})
            </h2>
            <span className="text-xs text-[#6e6e73]">
              Sorted by pincode match &amp; nearest distance
            </span>
          </div>
          {filteredDiscoverable.length === 0 ? (
            <EmptyState
              icon={<MapPin className="h-6 w-6" />}
              title="No distributors match this pincode/city filter"
              description="Reset pincode or toggle off 'Delivers Here' to browse regional wholesalers."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredDiscoverable.map((w) => (
                <Card key={w.id} className="p-5 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">{w.businessName}</span>
                      <StatusBadge status={w.verificationStatus} />
                    </div>
                    <p className="text-xs text-slate-500">
                      {w._count.products} SKUs
                      {w.deliveryRadiusKm ? ` · ${w.deliveryRadiusKm} km delivery radius` : ""}
                      {w.serviceablePincodes && w.serviceablePincodes.length > 0
                        ? ` · ${w.serviceablePincodes.length} PINs`
                        : ""}
                    </p>
                    <LocationBadgeRow
                      location={{
                        label: w.businessName,
                        address: w.address,
                        locality: w.locality,
                        city: w.city,
                        state: w.state,
                        pincode: w.pincode,
                        latitude: w.latitude,
                        longitude: w.longitude,
                      }}
                      originLocation={activeOrigin}
                      serviceability={w.serviceability}
                    />
                    {w.description && (
                      <p className="text-xs text-slate-500 line-clamp-2">{w.description}</p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => requestConnection(w.id)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Request Catalogue Access
                  </button>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={`Rate ${reviewTarget?.businessName ?? ""}`}
      >
        <form onSubmit={submitReview} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Rating (1 to 5 Stars)
            </label>
            <select
              value={rating}
              onChange={(e) => setRating(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} Stars
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Feedback Comment
            </label>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Timely dispatch, fresh stock..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReviewTarget(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white"
            >
              Save Rating
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
