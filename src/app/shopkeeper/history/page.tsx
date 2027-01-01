"use client";

import React, { useEffect, useState } from "react";
import { BookOpen, QrCode, Send } from "lucide-react";
import { formatDateTime, formatINR } from "@/lib/utils";
import { useToast } from "@/components/ToastProvider";
import { Card, EmptyState, LoadingState, Modal, StatCard, StatusBadge } from "@/components/ui";

interface ShopKhataAccount {
  id: string;
  wholesalerId: string;
  totalBilled: number;
  totalPaid: number;
  outstandingBalance: number;
  creditLimit?: number | null;
  paymentTermsDays?: number;
  wholesaler: {
    id: string;
    businessName: string;
    city: string;
    phone: string;
    upiId?: string | null;
  };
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

interface ShopSettlementItem {
  id: string;
  settlementNumber: string;
  amount: number;
  paymentMode: string;
  utrReference: string;
  status: string;
  rejectionReason?: string | null;
  createdAt: string;
  wholesaler: { id: string; businessName: string };
}

export default function ShopkeeperHistoryPage() {
  const { pushToast } = useToast();
  const [accounts, setAccounts] = useState<ShopKhataAccount[]>([]);
  const [settlements, setSettlements] = useState<ShopSettlementItem[]>([]);
  const [summary, setSummary] = useState({ totalBilled: 0, totalPaid: 0, outstanding: 0 });
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  const [payAcc, setPayAcc] = useState<ShopKhataAccount | null>(null);
  const [payAmt, setPayAmt] = useState("");
  const [payMode, setPayMode] = useState<"UPI" | "BANK_TRANSFER" | "CASH">("UPI");
  const [utrRef, setUtrRef] = useState("");
  const [payNote, setPayNote] = useState("");
  const [qrState, setQrState] = useState<{
    configured: boolean;
    upiId?: string | null;
    qrDataUrl?: string | null;
    upiUri?: string | null;
  } | null>(null);
  const [submittingPay, setSubmittingPay] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/shopkeeper/khata")
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        setAccounts(d.accounts ?? []);
        setSettlements(d.settlements ?? []);
        setSummary(d.summary ?? { totalBilled: 0, totalPaid: 0, outstanding: 0 });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  async function loadUpiQr(wholesalerId: string, amountNum: number) {
    if (!amountNum || amountNum <= 0) {
      setQrState(null);
      return;
    }
    try {
      const res = await fetch(
        `/api/shopkeeper/khata/settlements?wholesalerId=${encodeURIComponent(wholesalerId)}&amount=${amountNum}`
      );
      if (res.ok) setQrState(await res.json());
    } catch {
      // non-fatal
    }
  }

  async function submitSettlement(e: React.FormEvent) {
    e.preventDefault();
    if (!payAcc) return;
    setSubmittingPay(true);
    try {
      const res = await fetch("/api/shopkeeper/khata/settlements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wholesalerId: payAcc.wholesalerId,
          amount: Number(payAmt),
          paymentMode: payMode,
          utrReference: utrRef,
          notes: payNote || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to submit payment");
      pushToast(
        `Submitted settlement ${json.settlement.settlementNumber} for wholesaler verification!`,
        "success"
      );
      setPayAcc(null);
      setUtrRef("");
      setPayNote("");
      setQrState(null);
      setReloadTick((t) => t + 1);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", "error");
    } finally {
      setSubmittingPay(false);
    }
  }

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
                    {acc.wholesaler.city} · Ph: {acc.wholesaler.phone} · Terms: Net {acc.paymentTermsDays ?? 15}d
                    {acc.creditLimit ? ` · Credit Cap: ${formatINR(acc.creditLimit)}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-5 text-xs">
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
                  {Number(acc.outstandingBalance) > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const amt = Number(acc.outstandingBalance);
                        setPayAcc(acc);
                        setPayAmt(String(amt));
                        setUtrRef("");
                        loadUpiQr(acc.wholesalerId, amt);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071e3] px-3.5 py-2 font-semibold text-white hover:bg-[#005bb5]"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      Pay via UPI / UTR
                    </button>
                  )}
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

      {settlements.length > 0 && (
        <Card className="p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900">
            Submitted UPI / NEFT Settlement Requests
          </h2>
          <div className="space-y-2 text-xs">
            {settlements.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3"
              >
                <div>
                  <p className="font-bold text-slate-900">
                    {s.wholesaler.businessName} · {formatINR(s.amount)} ({s.paymentMode})
                  </p>
                  <p className="font-mono text-[11px] text-slate-500">
                    {s.settlementNumber} · Ref: {s.utrReference} · {formatDateTime(s.createdAt)}
                  </p>
                  {s.rejectionReason && (
                    <p className="text-rose-700 font-semibold mt-0.5">{s.rejectionReason}</p>
                  )}
                </div>
                <StatusBadge status={s.status} />
              </div>
            ))}
          </div>
        </Card>
      )}

      <Modal
        open={Boolean(payAcc)}
        onClose={() => setPayAcc(null)}
        title={`Settle Khata Dues · ${payAcc?.wholesaler.businessName ?? ""}`}
        subtitle="Scan Supplier UPI QR or transfer via NEFT and enter UTR Reference for ledger credit"
      >
        {payAcc && (
          <form onSubmit={submitSettlement} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Amount Paying (INR) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={payAmt}
                  onChange={(e) => {
                    setPayAmt(e.target.value);
                    loadUpiQr(payAcc.wholesalerId, Number(e.target.value));
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Channel
                </label>
                <select
                  value={payMode}
                  onChange={(e) =>
                    setPayMode(e.target.value as "UPI" | "BANK_TRANSFER" | "CASH")
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="UPI">UPI Scan &amp; Pay</option>
                  <option value="BANK_TRANSFER">NEFT / IMPS / RTGS</option>
                  <option value="CASH">Cash Paid to Rep</option>
                </select>
              </div>
            </div>

            {qrState && qrState.configured && qrState.qrDataUrl ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrState.qrDataUrl}
                  alt="UPI Payment QR"
                  className="h-36 w-36 rounded-xl border border-slate-200 bg-white p-1.5"
                />
                <div className="space-y-1.5 text-center sm:text-left">
                  <p className="font-bold text-slate-900 text-sm">
                    Scan with PhonePe / GPay / Paytm
                  </p>
                  <p className="font-mono text-slate-600">UPI ID: {qrState.upiId}</p>
                  {qrState.upiUri && (
                    <a
                      href={qrState.upiUri}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0071e3]/10 px-3 py-1.5 font-semibold text-[#0071e3]"
                    >
                      Open UPI App ({formatINR(Number(payAmt) || 0)})
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                Pay via bank / phone ({payAcc.wholesaler.phone}) or cash, then enter your UTR / receipt reference below.
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                UPI Transaction Ref / UTR Number * (min 4 chars)
              </label>
              <input
                required
                minLength={4}
                value={utrRef}
                onChange={(e) => setUtrRef(e.target.value)}
                placeholder="e.g. 436198204112"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Note (Optional)
              </label>
              <input
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="Towards Oct invoices..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayAcc(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingPay}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071e3] px-4 py-2 font-semibold text-white hover:bg-[#005bb5]"
              >
                <Send className="h-3.5 w-3.5" />
                {submittingPay ? "Submitting..." : "Submit Payment Proof"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
