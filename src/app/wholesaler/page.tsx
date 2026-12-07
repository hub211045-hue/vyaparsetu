"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Store,
  Package,
  ClipboardList,
  IndianRupee,
  AlertTriangle,
  PackagePlus,
  Truck,
  ArrowRight,
  Plus,
} from "lucide-react";
import { formatDate, formatINR } from "@/lib/utils";
import { Card, LoadingState, StatCard, StatusBadge } from "@/components/ui";

interface OverviewData {
  business: { businessName: string; verificationStatus: string; city: string };
  kpis: {
    connectedShopkeepers: number;
    pendingConnections: number;
    totalProducts: number;
    lowStockCount: number;
    pendingOrders: number;
    acceptedOrders: number;
    dispatchedOrders: number;
    todaysOrders: number;
    totalSales: number;
    outstandingCredit: number;
    pendingRestockRequests: number;
    activeOffers: number;
  };
  lowStockProducts: Array<{
    productId: string;
    name: string;
    unit: string;
    quantityAvailable: number;
    lowStockThreshold: number;
  }>;
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    status: string;
    totalAmount: number;
    createdAt: string;
    shopkeeper: { businessName: string; city: string };
    _count: { items: number };
  }>;
  topProducts: Array<{
    productName: string;
    quantity: number;
    revenue: number;
  }>;
}

export default function WholesalerDashboardPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/wholesaler/overview")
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

  if (loading || !data) return <LoadingState label="Loading wholesaler KPIs..." />;

  const { kpis } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Wholesaler Command Center</h1>
          <p className="text-sm text-slate-600">
            Live orders, stock health, retailer network, and Khata summary for{" "}
            <strong>{data.business.businessName}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/wholesaler/products/new"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
          >
            <Plus className="h-4 w-4" />
            Add Product
          </Link>
          <Link
            href="/wholesaler/offers"
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            Launch Offer
          </Link>
        </div>
      </div>

      {data.business.verificationStatus !== "VERIFIED" && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Your wholesaler KYC status is currently{" "}
          <strong>{data.business.verificationStatus}</strong>. Platform Admins review new wholesale firms before public verified directory listing.
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Gross Sales Volume"
          value={formatINR(kpis.totalSales)}
          hint={`${kpis.todaysOrders} orders placed today`}
          tone="emerald"
          icon={<IndianRupee className="h-5 w-5" />}
        />
        <StatCard
          label="Pending Orders"
          value={kpis.pendingOrders}
          hint={`${kpis.acceptedOrders} accepted / packing · ${kpis.dispatchedOrders} in transit`}
          tone="amber"
          icon={<ClipboardList className="h-5 w-5" />}
        />
        <StatCard
          label="Connected Kiranas"
          value={kpis.connectedShopkeepers}
          hint={`${kpis.pendingConnections} pending connection requests`}
          icon={<Store className="h-5 w-5" />}
        />
        <StatCard
          label="Khata Receivable"
          value={formatINR(kpis.outstandingCredit)}
          hint={`${kpis.pendingRestockRequests} open restock quotes`}
          tone="rose"
          icon={<PackagePlus className="h-5 w-5" />}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Active Catalogue SKUs"
          value={kpis.totalProducts}
          icon={<Package className="h-5 w-5" />}
        />
        <StatCard
          label="Low Stock Alerts"
          value={kpis.lowStockCount}
          tone={kpis.lowStockCount > 0 ? "rose" : "default"}
          icon={<AlertTriangle className="h-5 w-5" />}
        />
        <StatCard
          label="Dispatched Shipments"
          value={kpis.dispatchedOrders}
          tone="emerald"
          icon={<Truck className="h-5 w-5" />}
        />
        <StatCard
          label="Active Offers"
          value={kpis.activeOffers}
          tone="amber"
          icon={<ClipboardList className="h-5 w-5" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Orders */}
        <Card className="lg:col-span-7 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Recent Orders</h2>
            <Link
              href="/wholesaler/orders"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071e3] hover:underline"
            >
              Manage All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {data.recentOrders.length === 0 ? (
            <p className="text-xs text-slate-500">No orders placed yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recentOrders.map((o) => (
                <div
                  key={o.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900 font-mono">{o.orderNumber}</p>
                    <p className="text-slate-600">
                      {o.shopkeeper.businessName} · {o.shopkeeper.city} ·{" "}
                      {o._count.items} items
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="font-bold text-slate-900">{formatINR(o.totalAmount)}</p>
                      <p className="text-[11px] text-slate-400">{formatDate(o.createdAt)}</p>
                    </div>
                    <StatusBadge status={o.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Top Products & Low Stock */}
        <div className="lg:col-span-5 space-y-6">
          <Card className="p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900">Top Selling SKUs</h2>
            {data.topProducts.length === 0 ? (
              <p className="text-xs text-slate-500">Sales insights populate as orders flow.</p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {data.topProducts.map((tp) => (
                  <div key={tp.productName} className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-800 truncate">{tp.productName}</span>
                    <span className="font-bold text-[#0071e3] shrink-0">
                      {formatINR(tp.revenue)} ({tp.quantity})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Low Stock Watchlist</h2>
              <Link
                href="/wholesaler/products"
                className="text-xs font-semibold text-[#0071e3] hover:underline"
              >
                Update Stock
              </Link>
            </div>
            {data.lowStockProducts.length === 0 ? (
              <p className="text-xs text-teal-700 font-medium">
                All active products are comfortably stocked.
              </p>
            ) : (
              <div className="space-y-2 text-xs">
                {data.lowStockProducts.slice(0, 5).map((ls) => (
                  <div
                    key={ls.productId}
                    className="flex items-center justify-between rounded-lg bg-rose-50 border border-rose-200 px-3 py-2"
                  >
                    <span className="font-semibold text-rose-950 truncate">{ls.name}</span>
                    <span className="font-bold text-rose-700 shrink-0">
                      {ls.quantityAvailable} {ls.unit} left
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
