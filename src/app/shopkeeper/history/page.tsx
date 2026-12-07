"use client";

import React, { useEffect, useState } from "react";
import { BookOpen } from "lucide-react";
import { formatDateTime, formatINR } from "@/lib/utils";
import { Card, EmptyState, LoadingState, StatCard, StatusBadge } from "@/components/ui";

interface ShopKhataAccount {
  id: string;
  wholesalerId: string;
  totalBilled: number;
  totalPaid: number;
  outstandingBalance: number;
  wholesaler: { id: string; businessName: string; city: string; phone: string };
  transactions: Array<{
    id: string;
    type: string;
    amount: number;
    paymentMode: string;
    referenceNo?: string | null;
    description: string;
    createdAt: string;
  }>;
}

export default function ShopkeeperHistoryPage() {
  const [accounts, setAccounts] = useState<ShopKhataAccount[]>([]);
  const [summary, setSummary] = useState({ totalBilled: 0, totalPaid: 0, outstanding: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/shopkeeper/khata")
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        setAccounts(d.accounts ?? []);
        setSummary(d.summary ?? { totalBilled: 0, totalPaid: 0, outstanding: 0 });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingState label="Loading Khata & transaction history..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Digital Khata &amp; Payment History</h1>
        <p className="text-sm text-slate-600">
          Transparent distributor-wise trade ledger, settlements, and outstanding balances.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Total Purchases Billed" value={formatINR(summary.totalBilled)} />
        <StatCard
          label="Total Settled / Paid"
          value={formatINR(summary.totalPaid)}
          tone="emerald"
        />
        <StatCard
          label="Net Outstanding Payable"
          value={formatINR(summary.outstanding)}
          tone="rose"
        />
      </div>

      {accounts.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" />}
          title="No Khata ledger history yet"
          description="Your ledger entries populate automatically as orders are billed and settled."
        />
      ) : (
        <div className="space-y-4">
          {accounts.map((acc) => (
            <Card key={acc.id} className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {acc.wholesaler.businessName}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {acc.wholesaler.city} · Ph: {acc.wholesaler.phone}
                  </p>
                </div>
                <div className="flex items-center gap-6 text-xs">
                  <div>
                    <p className="text-slate-500">Billed</p>
                    <p className="font-bold">{formatINR(acc.totalBilled)}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Paid</p>
                    <p className="font-bold text-teal-700">{formatINR(acc.totalPaid)}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Payable Due</p>
                    <p className="text-base font-extrabold text-rose-700">
                      {formatINR(acc.outstandingBalance)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                {acc.transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs rounded-xl bg-slate-50 px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        status={tx.type === "CREDIT" ? "PAID" : tx.type === "DEBIT" ? "UNPAID" : "PENDING"}
                      />
                      <span className="font-medium text-slate-800">{tx.description}</span>
                      {tx.referenceNo && (
                        <span className="font-mono text-[11px] text-slate-500">
                          Ref: {tx.referenceNo}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-slate-500">{tx.paymentMode}</span>
                      <span
                        className={`font-bold ${
                          tx.type === "CREDIT" ? "text-teal-700" : "text-slate-900"
                        }`}
                      >
                        {tx.type === "CREDIT" ? "- " : "+ "}
                        {formatINR(tx.amount)}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatDateTime(tx.createdAt)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
