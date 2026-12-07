"use client";

import React, { useEffect, useState } from "react";
import { Check, X, Ban, Store, UserPlus } from "lucide-react";
import { formatINR } from "@/lib/utils";
import { useToast } from "@/components/ToastProvider";
import { Card, EmptyState, LoadingState, StatusBadge } from "@/components/ui";

interface ConnectionItem {
  id: string;
  status: string;
  initiatedBy: string;
  shopkeeper: {
    id: string;
    businessName: string;
    city: string;
    state: string;
    phone: string;
    gstNumber?: string | null;
    ownerProfile: { fullName: string; email: string };
  };
  stats: { orderCount: number; totalValue: number };
  khata?: { outstandingBalance: number } | null;
}

interface DiscoverableShopkeeper {
  id: string;
  businessName: string;
  city: string;
  state: string;
  verificationStatus: string;
}

export default function WholesalerShopkeepersPage() {
  const { pushToast } = useToast();
  const [connections, setConnections] = useState<ConnectionItem[]>([]);
  const [discoverable, setDiscoverable] = useState<DiscoverableShopkeeper[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    fetch("/api/wholesaler/shopkeepers")
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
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
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Connected Shopkeepers &amp; Retailers</h1>
        <p className="text-sm text-slate-600">
          Approve shopkeeper access requests to unlock private wholesale rates and credit ordering.
        </p>
      </div>

      {connections.length === 0 ? (
        <EmptyState
          icon={<Store className="h-6 w-6" />}
          title="No shopkeeper connections yet"
          description="Send connection invitations below or wait for kirana stores to request access."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {connections.map((c) => (
            <Card key={c.id} className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {c.shopkeeper.businessName}
                  </h3>
                  <p className="text-xs text-slate-600">
                    Owner: {c.shopkeeper.ownerProfile.fullName} · {c.shopkeeper.city},{" "}
                    {c.shopkeeper.state}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Ph: {c.shopkeeper.phone}
                    {c.shopkeeper.gstNumber ? ` · GST: ${c.shopkeeper.gstNumber}` : ""}
                  </p>
                </div>
                <StatusBadge status={c.status} />
              </div>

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

      {discoverable.length > 0 && (
        <div className="space-y-3 pt-2">
          <h2 className="text-lg font-bold text-slate-900">Invite Registered Kirana Stores</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {discoverable.map((s) => (
              <Card key={s.id} className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">{s.businessName}</p>
                  <p className="text-xs text-slate-500">
                    {s.city}, {s.state} · {s.verificationStatus}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => inviteShop(s.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 shrink-0"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Invite
                </button>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
