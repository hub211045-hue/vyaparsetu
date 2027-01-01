"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ExternalLink,
  ReceiptIndianRupee,
  RotateCcw,
} from "lucide-react";
import { formatDateTime, formatINR } from "@/lib/utils";

function safeEvidenceUrl(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}
import { useToast } from "@/components/ToastProvider";
import {
  Card,
  EmptyState,
  LoadingState,
  StatCard,
  StatusBadge,
} from "@/components/ui";

interface ReturnItemLine {
  productName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  gstRate: number;
  creditLineTotal: number;
}

interface ShopkeeperReturnRow {
  id: string;
  returnNumber: string;
  reason: string;
  status: string;
  creditAmount: number;
  creditNoteNumber?: string | null;
  notes?: string | null;
  evidenceUrl?: string | null;
  wholesalerNote?: string | null;
  items: ReturnItemLine[];
  createdAt: string;
  order: {
    id: string;
    orderNumber: string;
    totalAmount: number;
  };
  wholesaler: {
    id: string;
    businessName: string;
    city: string;
  };
}

export default function ShopkeeperReturnsPage() {
  const { pushToast } = useToast();
  const [returns, setReturns] = useState<ShopkeeperReturnRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("ALL");

  useEffect(() => {
    let active = true;
    fetch("/api/shopkeeper/returns")
      .then((r) => r.json())
      .then((d) => {
        if (active) setReturns(d.returns ?? []);
      })
      .catch(() => {
        if (active) pushToast("Failed to load return claims", "error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [pushToast]);

  if (loading) return <LoadingState label="Loading returns & credit notes..." />;

  const pendingCount = returns.filter((r) => r.status === "PENDING").length;
  const creditedRows = returns.filter((r) => r.status === "CREDITED");
  const creditedSum = creditedRows.reduce(
    (s, r) => s + Number(r.creditAmount),
    0
  );

  const filtered = returns.filter((r) =>
    filter === "ALL" ? true : r.status === filter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Returns, Damage Claims &amp; Credit Notes
          </h1>
          <p className="text-sm text-slate-600">
            Track shortage or damaged-stock claims filed on delivered orders and approved GST Credit Notes.
          </p>
        </div>
        <Link
          href="/shopkeeper/orders"
          className="inline-flex items-center gap-2 rounded-xl bg-[#0071e3] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#005bb5] transition-colors"
        >
          File Claim from Orders
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Total Filed Claims"
          value={returns.length}
          icon={<RotateCcw className="h-5 w-5" />}
        />
        <StatCard
          label="Awaiting Wholesaler"
          value={pendingCount}
          tone={pendingCount > 0 ? "amber" : "emerald"}
        />
        <StatCard
          label="Credited to Khata"
          value={formatINR(creditedSum)}
          hint={`${creditedRows.length} credit notes approved`}
          tone="emerald"
          icon={<ReceiptIndianRupee className="h-5 w-5" />}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: "ALL", label: `All (${returns.length})` },
          { id: "PENDING", label: `Pending (${pendingCount})` },
          { id: "CREDITED", label: `Credited (${creditedRows.length})` },
          { id: "REJECTED", label: "Rejected" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              filter === tab.id
                ? "bg-slate-900 text-white"
                : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<RotateCcw className="h-7 w-7" />}
          title="No return or damage claims yet"
          description='If a delivered shipment had damaged, expired, or missing items, open Track Orders and click "Return / Damage Claim" on that order.'
          action={
            <Link
              href="/shopkeeper/orders"
              className="rounded-xl bg-[#0071e3] px-4 py-2 text-sm font-semibold text-white hover:bg-[#005bb5]"
            >
              Go to Track Orders
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((ret) => {
            const safeEvidence = safeEvidenceUrl(ret.evidenceUrl);
            return (
              <Card key={ret.id} className="p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900 font-mono">
                        {ret.returnNumber}
                      </h3>
                      <StatusBadge status={ret.status} />
                      <StatusBadge status={ret.reason} />
                      {ret.creditNoteNumber && (
                        <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-mono font-semibold text-emerald-800">
                          Credit Note: {ret.creditNoteNumber}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      Supplier:{" "}
                      <span className="font-semibold text-slate-900">
                        {ret.wholesaler.businessName}
                      </span>{" "}
                      ({ret.wholesaler.city}) · Order{" "}
                      <span className="font-mono font-semibold">
                        {ret.order.orderNumber}
                      </span>{" "}
                      · {formatDateTime(ret.createdAt)}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-[11px] uppercase tracking-wider text-slate-500">
                      {ret.status === "CREDITED" ? "Credited Value" : "Claim Value"}
                    </p>
                    <p className="text-xl font-extrabold text-slate-900 tabular-nums">
                      {formatINR(ret.creditAmount)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {Array.isArray(ret.items) &&
                    ret.items.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">
                            {item.productName}
                          </p>
                          <p className="text-slate-500">
                            {item.quantity} {item.unit} × {formatINR(item.unitPrice)}{" "}
                            (+{item.gstRate}% GST)
                          </p>
                        </div>
                        <span className="font-bold text-slate-900 tabular-nums">
                          {formatINR(item.creditLineTotal)}
                        </span>
                      </div>
                    ))}
                </div>

                {(ret.notes || safeEvidence || ret.wholesalerNote) && (
                  <div className="space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                    {ret.notes && (
                      <p>
                        <span className="font-semibold">Your Note:</span>{" "}
                        {ret.notes}
                      </p>
                    )}
                    {safeEvidence && (
                      <p>
                        <a
                          href={safeEvidence}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-[#0071e3] hover:underline"
                        >
                          View Uploaded Proof
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </p>
                    )}
                    {ret.wholesalerNote && (
                      <p className="text-slate-900">
                        <span className="font-semibold">Wholesaler Remarks:</span>{" "}
                        {ret.wholesalerNote}
                      </p>
                    )}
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
