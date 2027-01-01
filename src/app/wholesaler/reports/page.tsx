"use client";

import React, { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { Package, Wallet, Download, AlertTriangle, Users } from "lucide-react";
import Link from "next/link";
import { formatINR } from "@/lib/utils";
import { Card, LoadingState, StatCard } from "@/components/ui";

interface ReportPayload {
  salesTrend: Array<{ date: string; revenue: number; orders: number }>;
  sourceBreakdown: Array<{ source: string; orders: number; value: number }>;
  topShopkeepers: Array<{ name: string; city: string; orders: number; revenue: number }>;
  topProducts: Array<{ name: string; qty: number; revenue: number }>;
  inventoryValue: number;
  outstandingCredit: number;
  totalProducts: number;
  dormantShopkeepers?: Array<{
    shopkeeperId: string;
    businessName: string;
    city: string;
    phone: string;
    daysIdle: number | null;
  }>;
  expiringBatchesCount?: number;
  expiringBatchRiskValue?: number;
}

export default function WholesalerReportsPage() {
  const [data, setData] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/wholesaler/reports")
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
  }, []);

  if (loading || !data) return <LoadingState label="Generating business reports..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Sales &amp; Inventory Analytics</h1>
          <p className="text-sm text-slate-600">
            Real-time revenue charts, top kirana accounts, SKU velocity, GSTR-1 accounting exports, and churn alerts.
          </p>
        </div>
        <a
          href="/api/wholesaler/reports/gstr1"
          className="inline-flex items-center gap-2 rounded-xl bg-[#0071e3] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
        >
          <Download className="h-4 w-4" />
          Export GSTR-1 / Tally CSV
        </a>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Stock Valuation"
          value={formatINR(data.inventoryValue)}
          hint={`${data.totalProducts} active SKUs`}
          tone="emerald"
          icon={<Package className="h-5 w-5" />}
        />
        <StatCard
          label="Khata Credit Receivable"
          value={formatINR(data.outstandingCredit)}
          tone="rose"
          icon={<Wallet className="h-5 w-5" />}
        />
        <StatCard
          label="Near-Expiry Batch Risk"
          value={formatINR(data.expiringBatchRiskValue ?? 0)}
          hint={`${data.expiringBatchesCount ?? 0} batches <= 30d`}
          tone="amber"
          icon={<AlertTriangle className="h-5 w-5" />}
        />
        <StatCard
          label="Dormant Shops (21d+)"
          value={data.dormantShopkeepers?.length ?? 0}
          hint="Follow-up opportunity"
          icon={<Users className="h-5 w-5" />}
        />
      </div>

      <Card className="p-5 space-y-4">
        <h2 className="text-base font-bold text-slate-900">Daily Order Revenue Trend</h2>
        <div className="h-72 w-full">
          {data.salesTrend.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-500">
              No sales timeline data yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.salesTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="revenue" name="Revenue (INR)" fill="#0071e3" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900">Top Shopkeeper Accounts</h2>
          <div className="divide-y divide-slate-100 text-xs">
            {data.topShopkeepers.map((s) => (
              <div key={s.name} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-slate-900">{s.name}</p>
                  <p className="text-slate-500">
                    {s.city} · {s.orders} orders
                  </p>
                </div>
                <span className="font-bold text-[#0071e3]">{formatINR(s.revenue)}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900">Best-Selling Products</h2>
          <div className="divide-y divide-slate-100 text-xs">
            {data.topProducts.map((p) => (
              <div key={p.name} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-slate-900">{p.name}</p>
                  <p className="text-slate-500">{p.qty} units sold</p>
                </div>
                <span className="font-bold text-[#0071e3]">{formatINR(p.revenue)}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Dormant / Churn-Risk Shopkeepers (21+ Days Without Order)
            </h2>
            <p className="text-xs text-slate-500">
              Connected kiranas that have gone quiet — launch a targeted offer or assign a rep beat visit.
            </p>
          </div>
          <Link
            href="/wholesaler/offers"
            className="text-xs font-semibold text-[#0071e3] hover:underline"
          >
            Launch Targeted Offer &rarr;
          </Link>
        </div>
        {!data.dormantShopkeepers || data.dormantShopkeepers.length === 0 ? (
          <p className="text-xs text-emerald-700 font-semibold">
            All connected shopkeepers placed orders within the last 21 days.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {data.dormantShopkeepers.map((s) => (
              <div
                key={s.shopkeeperId}
                className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 truncate">{s.businessName}</p>
                  <p className="text-slate-600">{s.city} · {s.phone}</p>
                </div>
                <span className="rounded-full bg-white border border-amber-300 px-2 py-0.5 text-[10px] font-bold text-amber-800 shrink-0">
                  {s.daysIdle === null ? "No orders yet" : `${s.daysIdle}d idle`}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
