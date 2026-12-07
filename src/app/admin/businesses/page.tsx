"use client";

import React, { useEffect, useState } from "react";
import { Building2, Check, X } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { Card, LoadingState, StatusBadge } from "@/components/ui";

interface BizRow {
  id: string;
  businessName: string;
  type: string;
  gstNumber?: string | null;
  licenseNumber?: string | null;
  city: string;
  state: string;
  verificationStatus: string;
  ownerProfile: { fullName: string; email: string; phone: string };
  _count: {
    products: number;
    wholesalerOrders: number;
    shopkeeperOrders: number;
  };
}

export default function AdminBusinessesPage() {
  const { pushToast } = useToast();
  const [businesses, setBusinesses] = useState<BizRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    const qs = typeFilter === "ALL" ? "" : `?type=${typeFilter}`;
    fetch(`/api/admin/businesses${qs}`)
      .then((r) => r.json())
      .then((d) => {
        if (active) setBusinesses(d.businesses ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [typeFilter, reloadTick]);

  async function updateVerify(id: string, verificationStatus: "VERIFIED" | "REJECTED") {
    const res = await fetch(`/api/admin/businesses/${id}/verify`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ verificationStatus }),
    });
    if (res.ok) {
      pushToast(`Business marked ${verificationStatus}`, "success");
      setReloadTick((t) => t + 1);
    }
  }

  if (loading) return <LoadingState label="Loading registered businesses..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Businesses Directory</h1>
        <p className="text-sm text-slate-600">
          Complete directory of Wholesale Firms and Retail Kirana Stores on VyaparSetu.
        </p>
      </div>

      <div className="flex gap-2">
        {["ALL", "WHOLESALER", "SHOPKEEPER"].map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTypeFilter(t)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
              typeFilter === t
                ? "bg-[#0071e3] text-white"
                : "bg-white border border-slate-200 text-slate-700"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {businesses.map((b) => (
          <Card key={b.id} className="p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-[#0071e3]" />
                  <h3 className="text-base font-bold text-slate-900">{b.businessName}</h3>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  {b.type} · Owner: {b.ownerProfile.fullName} ({b.ownerProfile.email})
                </p>
                <p className="text-xs text-slate-500">
                  {b.city}, {b.state} · GST: {b.gstNumber || "N/A"}
                </p>
              </div>
              <StatusBadge status={b.verificationStatus} />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
              <span className="text-slate-600">
                {b.type === "WHOLESALER"
                  ? `${b._count.products} SKUs · ${b._count.wholesalerOrders} orders`
                  : `${b._count.shopkeeperOrders} orders placed`}
              </span>
              <div className="flex gap-2">
                {b.verificationStatus !== "VERIFIED" && (
                  <button
                    type="button"
                    onClick={() => updateVerify(b.id, "VERIFIED")}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0071e3] px-3 py-1.5 font-semibold text-white"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Approve KYC
                  </button>
                )}
                {b.verificationStatus !== "REJECTED" && (
                  <button
                    type="button"
                    onClick={() => updateVerify(b.id, "REJECTED")}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-50 border border-rose-200 px-3 py-1.5 font-semibold text-rose-700"
                  >
                    <X className="h-3.5 w-3.5" />
                    Reject
                  </button>
                )}
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
