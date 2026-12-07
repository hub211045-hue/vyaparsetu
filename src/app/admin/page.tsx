"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  Building2,
  Store,
  ShieldCheck,
  IndianRupee,
  ClipboardList,
  AlertCircle,
  Check,
  ArrowRight,
} from "lucide-react";
import { formatDate, formatINR } from "@/lib/utils";
import { useToast } from "@/components/ToastProvider";
import { Card, LoadingState, StatCard, StatusBadge } from "@/components/ui";

interface AdminOverview {
  kpis: {
    totalUsers: number;
    totalWholesalers: number;
    totalShopkeepers: number;
    pendingVerifications: number;
    totalProducts: number;
    totalCategories: number;
    totalOrders: number;
    openComplaints: number;
    grossTradeVolume: number;
  };
  pendingBusinesses: Array<{
    id: string;
    businessName: string;
    type: string;
    city: string;
    state: string;
    gstNumber?: string | null;
    ownerProfile: { fullName: string; email: string };
  }>;
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    status: string;
    totalAmount: number;
    createdAt: string;
    wholesaler?: { businessName: string };
    shopkeeper?: { businessName: string };
  }>;
}

export default function AdminDashboardPage() {
  const { pushToast } = useToast();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/overview")
      .then((r) => r.json())
      .then((d) => {
        if (active) setData(d);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  async function quickVerify(id: string) {
    const res = await fetch(`/api/admin/businesses/${id}/verify`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ verificationStatus: "VERIFIED" }),
    });
    if (res.ok) {
      pushToast("Business verified successfully!", "success");
      setReloadTick((t) => t + 1);
    }
  }

  if (loading || !data) return <LoadingState label="Loading Admin command center..." />;

  const { kpis } = data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Platform Governance Console</h1>
        <p className="text-sm text-slate-600">
          Monitor trade volume, verify KYC applications, audit platform orders, and resolve business disputes.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Platform Trade Volume"
          value={formatINR(kpis.grossTradeVolume)}
          hint={`${kpis.totalOrders} total B2B orders`}
          tone="emerald"
          icon={<IndianRupee className="h-5 w-5" />}
        />
        <StatCard
          label="Pending KYC Queue"
          value={kpis.pendingVerifications}
          hint="Firms awaiting approval"
          tone={kpis.pendingVerifications > 0 ? "amber" : "default"}
          icon={<ShieldCheck className="h-5 w-5" />}
        />
        <StatCard
          label="Active Trade Accounts"
          value={`${kpis.totalWholesalers}W · ${kpis.totalShopkeepers}S`}
          hint={`${kpis.totalUsers} registered users`}
          icon={<Users className="h-5 w-5" />}
        />
        <StatCard
          label="Open Support Tickets"
          value={kpis.openComplaints}
          hint={`${kpis.totalProducts} SKUs · ${kpis.totalCategories} categories`}
          tone={kpis.openComplaints > 0 ? "rose" : "default"}
          icon={<AlertCircle className="h-5 w-5" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="h-4 w-4 text-amber-600" />
              Pending Verifications
            </h2>
            <Link
              href="/admin/verification"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071e3] hover:underline"
            >
              Review Queue <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {data.pendingBusinesses.length === 0 ? (
            <p className="text-xs text-teal-700 font-medium">
              All registered firms are verified.
            </p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {data.pendingBusinesses.map((b) => (
                <div
                  key={b.id}
                  className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">{b.businessName}</p>
                    <p className="text-slate-500 truncate">
                      {b.type} · {b.city}, {b.state}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => quickVerify(b.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0071e3] px-2.5 py-1.5 font-semibold text-white hover:bg-[#005bb5] transition-colors shrink-0"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Verify
                  </button>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-7 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-[#0071e3]" />
              Recent Platform Orders
            </h2>
            <Link
              href="/admin/orders"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071e3] hover:underline"
            >
              Inspect Orders <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {data.recentOrders.map((o) => (
              <div
                key={o.id}
                className="py-3 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <p className="font-bold font-mono text-slate-900">{o.orderNumber}</p>
                  <p className="text-slate-600 flex items-center gap-1">
                    <Store className="h-3 w-3" />
                    {o.wholesaler?.businessName} → {o.shopkeeper?.businessName}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="font-bold text-[#0071e3]">{formatINR(o.totalAmount)}</p>
                    <p className="text-[11px] text-slate-400">{formatDate(o.createdAt)}</p>
                  </div>
                  <StatusBadge status={o.status} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
