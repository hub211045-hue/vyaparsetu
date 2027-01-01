"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  ClipboardList,
  Truck,
  Sparkles,
  Megaphone,
  Wallet,
  ArrowRight,
  Receipt,
  MapPin,
} from "lucide-react";
import { formatDate, formatINR } from "@/lib/utils";
import {
  OrderInvoiceModal,
  type InvoiceOrderData,
} from "@/components/OrderInvoiceModal";
import {
  OrderTrackingModal,
  type TrackableOrder,
} from "@/components/OrderTrackingModal";
import { Card, LoadingState, StatCard, StatusBadge } from "@/components/ui";

type OverviewOrder = InvoiceOrderData & TrackableOrder;

interface ShopOverview {
  business: { businessName: string; verificationStatus: string; city: string };
  kpis: {
    connectedWholesalers: number;
    totalOrders: number;
    pendingOrders: number;
    inTransitOrders: number;
    newArrivalsCount: number;
    pendingOffersCount: number;
    openRestockCount: number;
    totalSpend: number;
    outstandingPayable: number;
  };
  recentOrders: OverviewOrder[];
  latestArrivals: Array<{
    id: string;
    name: string;
    brand: string;
    sellingPrice: number;
    unit: string;
    wholesaler: { businessName: string };
  }>;
  activeOffers: Array<{
    id: string;
    offer: {
      id: string;
      title: string;
      offerPrice?: number | null;
      validUntil: string;
      wholesaler: { businessName: string };
    };
  }>;
  smartRestocks?: Array<{
    productId: string;
    productName: string;
    avgOrderQty: number;
    avgCycleDays: number;
    daysSinceLastOrder: number;
    urgencyScore: number;
    reason: string;
  }>;
}

export default function ShopkeeperDashboardPage() {
  const [data, setData] = useState<ShopOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [invoiceOrder, setInvoiceOrder] = useState<OverviewOrder | null>(null);
  const [trackingOrder, setTrackingOrder] = useState<OverviewOrder | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/shopkeeper/overview")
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

  if (loading || !data) return <LoadingState label="Loading shopkeeper overview..." />;

  const { kpis } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Welcome, {data.business.businessName}
          </h1>
          <p className="text-sm text-slate-600">
            Browse connected wholesalers, claim exclusive deals, track deliveries, and manage your store ledger.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/shopkeeper/catalogue"
            className="rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
          >
            Browse Catalogue
          </Link>
          <Link
            href="/shopkeeper/restock-requests"
            className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            Request Missing Stock
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Connected Distributors"
          value={kpis.connectedWholesalers}
          hint="Authorized price access"
          tone="emerald"
          icon={<Building2 className="h-5 w-5" />}
        />
        <StatCard
          label="Active Orders"
          value={kpis.pendingOrders + kpis.inTransitOrders}
          hint={`${kpis.inTransitOrders} currently dispatched`}
          tone="amber"
          icon={<Truck className="h-5 w-5" />}
        />
        <StatCard
          label="Pending Offers"
          value={kpis.pendingOffersCount}
          hint={`${kpis.newArrivalsCount} new arrivals`}
          icon={<Megaphone className="h-5 w-5" />}
        />
        <StatCard
          label="Khata Balance Payable"
          value={formatINR(kpis.outstandingPayable)}
          hint={`Lifetime volume ${formatINR(kpis.totalSpend)}`}
          tone="rose"
          icon={<Wallet className="h-5 w-5" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-[#0071e3]" />
              Recent Orders &amp; Tracking
            </h2>
            <Link
              href="/shopkeeper/orders"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071e3] hover:underline"
            >
              All Orders <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {data.recentOrders.length === 0 ? (
            <p className="text-xs text-slate-500">No orders placed yet.</p>
          ) : (
            <div className="space-y-3">
              {data.recentOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold font-mono text-slate-900">
                        {ord.orderNumber}
                      </span>
                      <StatusBadge status={ord.status} />
                    </div>
                    <p className="text-slate-600 mt-1">
                      From: <strong>{ord.wholesaler?.businessName}</strong> ·{" "}
                      {formatDate(ord.createdAt)} ·{" "}
                      <span className="font-bold text-[#0071e3]">
                        {formatINR(ord.totalAmount)}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setInvoiceOrder(ord)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Receipt className="h-3.5 w-3.5 text-[#0071e3]" />
                      Invoice
                    </button>
                    <button
                      type="button"
                      onClick={() => setTrackingOrder(ord)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <MapPin className="h-3.5 w-3.5 text-amber-600" />
                      Track
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <div className="lg:col-span-5 space-y-6">
          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-amber-600" />
                Latest New Arrivals
              </h2>
              <Link
                href="/shopkeeper/new-arrivals"
                className="text-xs font-semibold text-[#0071e3] hover:underline"
              >
                Explore
              </Link>
            </div>
            <div className="space-y-2.5 text-xs">
              {data.latestArrivals.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-2.5"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">{p.name}</p>
                    <p className="text-slate-500 truncate">
                      {p.brand} · {p.wholesaler.businessName}
                    </p>
                  </div>
                  <span className="font-bold text-[#0071e3] shrink-0">
                    {formatINR(p.sellingPrice)}/{p.unit}
                  </span>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">AI Smart Restock Advisor</h2>
              <Link
                href="/shopkeeper/catalogue"
                className="text-xs font-semibold text-[#0071e3] hover:underline"
              >
                Reorder SKUs
              </Link>
            </div>
            {(!data.smartRestocks || data.smartRestocks.length === 0) ? (
              <p className="text-xs text-slate-500">
                Predictions appear once you build repeat order cadence across SKUs.
              </p>
            ) : (
              <div className="space-y-2 text-xs">
                {data.smartRestocks.slice(0, 4).map((sr) => (
                  <div
                    key={sr.productId}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{sr.productName}</p>
                      <p className="text-[11px] text-slate-500 truncate">{sr.reason}</p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                        sr.urgencyScore >= 70
                          ? "bg-rose-100 text-rose-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      Avg {sr.avgOrderQty} qty
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Active Offers</h2>
              <Link
                href="/shopkeeper/offers"
                className="text-xs font-semibold text-[#0071e3] hover:underline"
              >
                Claim Offers
              </Link>
            </div>
            {data.activeOffers.length === 0 ? (
              <p className="text-xs text-slate-500">All pending offers reviewed.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {data.activeOffers.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-amber-200 bg-amber-50/70 p-3"
                  >
                    <p className="font-bold text-slate-900">{item.offer.title}</p>
                    <p className="text-slate-600 mt-0.5">
                      {item.offer.wholesaler.businessName} · Till{" "}
                      {formatDate(item.offer.validUntil)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <OrderInvoiceModal
        order={invoiceOrder}
        open={Boolean(invoiceOrder)}
        onClose={() => setInvoiceOrder(null)}
      />
      <OrderTrackingModal
        order={trackingOrder}
        open={Boolean(trackingOrder)}
        onClose={() => setTrackingOrder(null)}
      />
    </div>
  );
}
