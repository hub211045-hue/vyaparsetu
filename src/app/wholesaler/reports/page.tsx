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
import { IndianRupee, Package, Wallet } from "lucide-react";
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
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Sales &amp; Inventory Analytics</h1>
        <p className="text-sm text-slate-600">
          Real-time revenue charts, top kirana accounts, SKU velocity, and warehouse valuation.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
          label="Active Order Channels"
          value={data.sourceBreakdown.length}
          hint="Catalogue · Offers · Restock · Sales Rep"
          tone="amber"
          icon={<IndianRupee className="h-5 w-5" />}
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
    </div>
  );
}
