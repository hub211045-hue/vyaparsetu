"use client";

import React, { useEffect, useState } from "react";
import { Wallet, Plus, CheckCircle2, XCircle, BellRing, SlidersHorizontal } from "lucide-react";
import { formatDateTime, formatINR } from "@/lib/utils";
import { useToast } from "@/components/ToastProvider";
import { Card, EmptyState, LoadingState, Modal, StatCard, StatusBadge } from "@/components/ui";

interface KhataAcc {
  id: string;
  shopkeeperId: string;
  totalBilled: number;
  totalPaid: number;
  outstandingBalance: number;
  creditLimit?: number | null;
  paymentTermsDays?: number;
  lastReminderSentAt?: string | null;
  shopkeeper: { id: string; businessName: string; city: string; phone: string };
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

interface PendingSettlement {
  id: string;
  settlementNumber: string;
  amount: number;
  paymentMode: string;
  utrReference: string;
  notes?: string | null;
  status: string;
  createdAt: string;
  shopkeeper: { id: string; businessName: string; city: string };
}

export default function WholesalerKhataPage() {
  const { pushToast } = useToast();
  const [accounts, setAccounts] = useState<KhataAcc[]>([]);
  const [settlements, setSettlements] = useState<PendingSettlement[]>([]);
  const [agingBuckets, setAgingBuckets] = useState({
    current0to15: 0,
    due16to30: 0,
    overdue30Plus: 0,
    overdueOrders: 0,
  });
  const [summary, setSummary] = useState({ totalBilled: 0, totalPaid: 0, outstanding: 0 });
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  const [termsAcc, setTermsAcc] = useState<KhataAcc | null>(null);
  const [creditLimitInput, setCreditLimitInput] = useState("");
  const [termsDaysInput, setTermsDaysInput] = useState("15");
  const [savingTerms, setSavingTerms] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [shopkeeperId, setShopkeeperId] = useState("");
  const [txType, setTxType] = useState("CREDIT");
  const [amount, setAmount] = useState("");
  const [paymentMode, setPaymentMode] = useState("UPI");
  const [referenceNo, setReferenceNo] = useState("");
  const [description, setDescription] = useState("Payment received against ledger");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/wholesaler/khata")
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        setAccounts(d.accounts ?? []);
        setSettlements(d.settlements ?? []);
        if (d.agingBuckets) setAgingBuckets(d.agingBuckets);
        setSummary(d.summary ?? { totalBilled: 0, totalPaid: 0, outstanding: 0 });
        if ((d.accounts ?? []).length > 0) {
          setShopkeeperId((prev) => prev || d.accounts[0].shopkeeperId);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  async function recordEntry(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/wholesaler/khata", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopkeeperId,
          type: txType,
          amount: Number(amount),
          paymentMode,
          referenceNo,
          description,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to record transaction");
      pushToast("Khata ledger updated cleanly!", "success");
      setModalOpen(false);
      setAmount("");
      setReferenceNo("");
      setReloadTick((t) => t + 1);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function saveCreditTerms(e: React.FormEvent) {
    e.preventDefault();
    if (!termsAcc) return;
    setSavingTerms(true);
    try {
      const res = await fetch("/api/wholesaler/khata/terms", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopkeeperId: termsAcc.shopkeeperId,
          creditLimit: creditLimitInput.trim() === "" ? null : Number(creditLimitInput),
          paymentTermsDays: Number(termsDaysInput) || 15,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update terms");
      pushToast("Credit limit & net terms updated!", "success");
      setTermsAcc(null);
      setReloadTick((t) => t + 1);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", "error");
    } finally {
      setSavingTerms(false);
    }
  }

  async function sendDueReminder(shopkeeperId: string) {
    const res = await fetch("/api/wholesaler/khata/terms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shopkeeperId }),
    });
    const json = await res.json();
    if (res.ok) {
      pushToast(
        json.emailed
          ? "Reminder notification + email sent!"
          : "Payment reminder notification sent!",
        "success"
      );
      setReloadTick((t) => t + 1);
    } else {
      pushToast(json.error || "Failed to send reminder", "error");
    }
  }

  async function reviewSettlement(id: string, action: "VERIFY" | "REJECT") {
    const res = await fetch(`/api/wholesaler/khata/settlements/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        ...(action === "REJECT" ? { rejectionReason: "UTR not matched in bank statement" } : {}),
      }),
    });
    const json = await res.json();
    if (res.ok) {
      pushToast(
        action === "VERIFY" ? "Payment verified & Khata credited!" : "Settlement rejected",
        action === "VERIFY" ? "success" : "info"
      );
      setReloadTick((t) => t + 1);
    } else {
      pushToast(json.error || "Failed to process", "error");
    }
  }

  if (loading) return <LoadingState label="Loading Digital Khata ledger..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Digital Khata Ledger</h1>
          <p className="text-sm text-slate-600">
            Track retailer credit dues, UPI/NEFT settlements, and running ledger statements.
          </p>
        </div>
        {accounts.length > 0 && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0071e3] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
          >
            <Plus className="h-4 w-4" />
            Record Payment / Entry
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Billed" value={formatINR(summary.totalBilled)} />
        <StatCard
          label="Total Collected"
          value={formatINR(summary.totalPaid)}
          tone="emerald"
        />
        <StatCard
          label="Net Receivable Due"
          value={formatINR(summary.outstanding)}
          tone="rose"
        />
        <StatCard
          label="30+ Days Overdue"
          value={formatINR(agingBuckets.overdue30Plus)}
          hint={`0–15d: ${formatINR(agingBuckets.current0to15)} · 16–30d: ${formatINR(agingBuckets.due16to30)}`}
          tone="amber"
        />
      </div>

      {settlements.filter((s) => s.status === "PENDING").length > 0 && (
        <Card className="p-5 space-y-3 border-amber-300 bg-amber-50/40">
          <h2 className="text-base font-bold text-slate-900">
            Pending Shopkeeper UPI / UTR Settlements ({settlements.filter((s) => s.status === "PENDING").length})
          </h2>
          <div className="space-y-2">
            {settlements
              .filter((s) => s.status === "PENDING")
              .map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white border border-amber-200 p-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      {s.shopkeeper.businessName} · {formatINR(s.amount)} ({s.paymentMode})
                    </p>
                    <p className="text-slate-600 font-mono mt-0.5">
                      Ref: {s.utrReference} · {s.settlementNumber} · {formatDateTime(s.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => reviewSettlement(s.id, "VERIFY")}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Verify &amp; Credit Khata
                    </button>
                    <button
                      type="button"
                      onClick={() => reviewSettlement(s.id, "REJECT")}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </Card>
      )}

      {accounts.length === 0 ? (
        <EmptyState
          icon={<Wallet className="h-6 w-6" />}
          title="No active Khata accounts yet"
          description="Khata ledgers are created automatically whenever connected shopkeepers place orders."
        />
      ) : (
        <div className="space-y-4">
          {accounts.map((acc) => (
            <Card key={acc.id} className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {acc.shopkeeper.businessName}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {acc.shopkeeper.city} · Ph: {acc.shopkeeper.phone} · Terms: Net {acc.paymentTermsDays ?? 15}d ·{" "}
                    {acc.creditLimit ? `Credit Cap: ${formatINR(acc.creditLimit)}` : "No Credit Cap"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <div>
                    <p className="text-slate-500">Billed</p>
                    <p className="font-bold text-slate-900">{formatINR(acc.totalBilled)}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Paid</p>
                    <p className="font-bold text-teal-700">{formatINR(acc.totalPaid)}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Balance Due</p>
                    <p className="text-base font-extrabold text-rose-700">
                      {formatINR(acc.outstandingBalance)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setTermsAcc(acc);
                        setCreditLimitInput(acc.creditLimit ? String(acc.creditLimit) : "");
                        setTermsDaysInput(String(acc.paymentTermsDays ?? 15));
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <SlidersHorizontal className="h-3 w-3" />
                      Credit Terms
                    </button>
                    {Number(acc.outstandingBalance) > 0 && (
                      <button
                        type="button"
                        onClick={() => sendDueReminder(acc.shopkeeperId)}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        <BellRing className="h-3 w-3" />
                        Remind Due
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                {acc.transactions.slice(0, 5).map((tx) => (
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Khata Ledger Transaction"
      >
        <form onSubmit={recordEntry} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Shopkeeper Ledger *
            </label>
            <select
              value={shopkeeperId}
              onChange={(e) => setShopkeeperId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {accounts.map((a) => (
                <option key={a.shopkeeperId} value={a.shopkeeperId}>
                  {a.shopkeeper.businessName} (Due: {formatINR(a.outstandingBalance)})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Entry Type
              </label>
              <select
                value={txType}
                onChange={(e) => setTxType(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="CREDIT">Payment Received (CREDIT)</option>
                <option value="DEBIT">Additional Charge (DEBIT)</option>
                <option value="ADJUSTMENT">Discount / Waiver (ADJUSTMENT)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Amount (INR) *
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payment Mode
              </label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="UPI">UPI</option>
                <option value="CASH">Cash</option>
                <option value="BANK_TRANSFER">Bank Transfer / NEFT</option>
                <option value="CREDIT">Credit Ledger</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reference / UTR No.
              </label>
              <input
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="UPI-123456"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description *
            </label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white"
            >
              {submitting ? "Recording..." : "Save Ledger Entry"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(termsAcc)}
        onClose={() => setTermsAcc(null)}
        title={`Credit Limit & Net Terms · ${termsAcc?.shopkeeper.businessName ?? ""}`}
        subtitle="Prevent excess Khata exposure and set automatic invoice due dates"
      >
        <form onSubmit={saveCreditTerms} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Max Credit Limit (INR — leave empty for unlimited)
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={creditLimitInput}
                onChange={(e) => setCreditLimitInput(e.target.value)}
                placeholder="e.g. 150000"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payment Terms (Days)
              </label>
              <select
                value={termsDaysInput}
                onChange={(e) => setTermsDaysInput(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="7">Net 7 Days</option>
                <option value="15">Net 15 Days</option>
                <option value="30">Net 30 Days</option>
                <option value="45">Net 45 Days</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setTermsAcc(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingTerms}
              className="rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005bb5]"
            >
              {savingTerms ? "Saving..." : "Save Credit Terms"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
