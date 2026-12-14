"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, X, Ban, Store, UserPlus, MapPin, Search } from "lucide-react";
import type { DeliveryServiceabilityResult } from "@/lib/location-utils";
import { formatINR } from "@/lib/utils";
import { useToast } from "@/components/ToastProvider";
import { LocationBadgeRow } from "@/components/location/LocationBadgeRow";
import { Card, EmptyState, LoadingState, StatusBadge } from "@/components/ui";

interface HubLocation {
  address: string;
  locality?: string | null;
  city: string;
  state: string;
  pincode: string;
  latitude?: number | null;
  longitude?: number | null;
  deliveryRadiusKm?: number | null;
  serviceablePincodes?: string[];
}

interface ConnectionItem {
  id: string;
  status: string;
  initiatedBy: string;
  shopkeeper: {
    id: string;
    businessName: string;
    address?: string | null;
    locality?: string | null;
    city: string;
    state: string;
    pincode: string;
    latitude?: number | null;
    longitude?: number | null;
    phone: string;
    gstNumber?: string | null;
    ownerProfile: { fullName: string; email: string };
  };
  stats: { orderCount: number; totalValue: number };
  khata?: { outstandingBalance: number } | null;
  serviceability?: DeliveryServiceabilityResult;
}

interface DiscoverableShopkeeper {
  id: string;
  businessName: string;
  address?: string | null;
  locality?: string | null;
  city: string;
  state: string;
  pincode: string;
  latitude?: number | null;
  longitude?: number | null;
  verificationStatus: string;
  serviceability?: DeliveryServiceabilityResult;
}

export default function WholesalerShopkeepersPage() {
  const { pushToast } = useToast();
  const [hubLocation, setHubLocation] = useState<HubLocation | null>(null);
  const [connections, setConnections] = useState<ConnectionItem[]>([]);
  const [discoverable, setDiscoverable] = useState<DiscoverableShopkeeper[]>([]);
  const [locationQuery, setLocationQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    fetch("/api/wholesaler/shopkeepers")
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        setHubLocation(d.wholesalerLocation ?? null);
        setConnections(d.connections ?? []);
        setDiscoverable(d.discoverableShopkeepers ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const filteredConnections = useMemo(() => {
    const q = locationQuery.trim().toLowerCase();
    if (!q) return connections;
    return connections.filter(
      (c) =>
        c.shopkeeper.businessName.toLowerCase().includes(q) ||
        c.shopkeeper.city.toLowerCase().includes(q) ||
        (c.shopkeeper.locality ?? "").toLowerCase().includes(q) ||
        c.shopkeeper.pincode.includes(q)
    );
  }, [connections, locationQuery]);

  const filteredDiscoverable = useMemo(() => {
    const q = locationQuery.trim().toLowerCase();
    if (!q) return discoverable;
    return discoverable.filter(
      (s) =>
        s.businessName.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q) ||
        (s.locality ?? "").toLowerCase().includes(q) ||
        s.pincode.includes(q)
    );
  }, [discoverable, locationQuery]);

  async function updateConn(id: string, status: "ACCEPTED" | "REJECTED" | "BLOCKED") {
    const res = await fetch(`/api/wholesaler/connections/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      pushToast(`Shopkeeper connection updated to ${status}`, "success");
      setReloadTick((t) => t + 1);
    } else {
      pushToast("Action failed", "error");
    }
  }

  async function inviteShop(targetBusinessId: string) {
    const res = await fetch("/api/wholesaler/shopkeepers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetBusinessId }),
    });
    const json = await res.json();
    if (res.ok) {
      pushToast("Connection invite sent to shopkeeper", "success");
      setReloadTick((t) => t + 1);
    } else {
      pushToast(json.error || "Failed to send invite", "error");
    }
  }

  if (loading) return <LoadingState label="Loading connected shopkeepers..." />;

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Connected Shopkeepers &amp; Retailers</h1>
            <p className="text-sm text-slate-600">
              Approve nearby kirana requests, view distance from your depot, and invite stores inside your delivery zone.
            </p>
          </div>
          {hubLocation && (
            <Link
              href="/wholesaler/settings"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-black/[0.08] px-3 py-2 text-xs font-medium text-[#424245] hover:border-[#0071e3]"
            >
              <MapPin className="h-3.5 w-3.5 text-[#0071e3]" />
              <span>
                Depot: <strong>{hubLocation.city} · {hubLocation.pincode}</strong>
                {hubLocation.deliveryRadiusKm ? ` (${hubLocation.deliveryRadiusKm} km)` : ""}
              </span>
            </Link>
          )}
        </div>

        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={locationQuery}
            onChange={(e) => setLocationQuery(e.target.value)}
            placeholder="Filter stores by name, locality, city, or pincode..."
            className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs focus:border-[#0071e3] focus:outline-hidden"
          />
        </div>
      </div>

      {filteredConnections.length === 0 ? (
        <EmptyState
          icon={<Store className="h-6 w-6" />}
          title="No matching shopkeeper connections"
          description="Send connection invitations below or adjust your city/pincode filter."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredConnections.map((c) => (
            <Card key={c.id} className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {c.shopkeeper.businessName}
                  </h3>
                  <p className="text-xs text-slate-600">
                    Owner: {c.shopkeeper.ownerProfile.fullName}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Ph: {c.shopkeeper.phone}
                    {c.shopkeeper.gstNumber ? ` · GST: ${c.shopkeeper.gstNumber}` : ""}
                  </p>
                </div>
                <StatusBadge status={c.status} />
              </div>

              <LocationBadgeRow
                location={{
                  label: c.shopkeeper.businessName,
                  address: c.shopkeeper.address,
                  locality: c.shopkeeper.locality,
                  city: c.shopkeeper.city,
                  state: c.shopkeeper.state,
                  pincode: c.shopkeeper.pincode,
                  latitude: c.shopkeeper.latitude,
                  longitude: c.shopkeeper.longitude,
                }}
                originLocation={hubLocation}
                serviceability={c.serviceability}
              />

              <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 border border-slate-100 p-3 text-xs">
                <div>
                  <p className="text-slate-500">Orders</p>
                  <p className="font-bold text-slate-900">{c.stats.orderCount}</p>
                </div>
                <div>
                  <p className="text-slate-500">Trade Vol.</p>
                  <p className="font-bold text-[#0071e3]">{formatINR(c.stats.totalValue)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Khata Due</p>
                  <p className="font-bold text-rose-700">
                    {formatINR(c.khata?.outstandingBalance ?? 0)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {c.status === "PENDING" && (
                  <>
                    <button
                      type="button"
                      onClick={() => updateConn(c.id, "ACCEPTED")}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0071e3] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve Store
                    </button>
                    <button
                      type="button"
                      onClick={() => updateConn(c.id, "REJECTED")}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </>
                )}
                {c.status === "ACCEPTED" && (
                  <button
                    type="button"
                    onClick={() => updateConn(c.id, "BLOCKED")}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    Block Access
                  </button>
                )}
                {(c.status === "REJECTED" || c.status === "BLOCKED") && (
                  <button
                    type="button"
                    onClick={() => updateConn(c.id, "ACCEPTED")}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0071e3]/12 px-3 py-1.5 text-xs font-semibold text-[#0071e3]"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Restore Connection
                  </button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {filteredDiscoverable.length > 0 && (
        <div className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900">
              Invite Registered Kirana Stores ({filteredDiscoverable.length})
            </h2>
            <span className="text-xs text-[#6e6e73]">Sorted nearest to your depot</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredDiscoverable.map((s) => (
              <Card key={s.id} className="p-4 flex flex-col justify-between gap-3">
                <div className="space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-slate-900 truncate">{s.businessName}</p>
                    <StatusBadge status={s.verificationStatus} />
                  </div>
                  <LocationBadgeRow
                    location={{
                      label: s.businessName,
                      address: s.address,
                      locality: s.locality,
                      city: s.city,
                      state: s.state,
                      pincode: s.pincode,
                      latitude: s.latitude,
                      longitude: s.longitude,
                    }}
                    originLocation={hubLocation}
                    serviceability={s.serviceability}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => inviteShop(s.id)}
                  className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Invite Store
                </button>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
