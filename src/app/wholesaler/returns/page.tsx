"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  RotateCcw,
  XCircle,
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
  FormField,
  LoadingState,
  Modal,
  StatCard,
  StatusBadge,
  TEXTAREA_CLASS,
} from "@/components/ui";

interface ReturnItemLine {
  productName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  gstRate: number;
  creditLineTotal: number;
}

interface WholesalerReturnRow {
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
  resolvedAt?: string | null;
  order: {
    id: string;
    orderNumber: string;
    totalAmount: number;
  };
  shopkeeper: {
    id: string;
    businessName: string;
    city: string;
    phone?: string | null;
  };
}

export default function WholesalerReturnsPage() {
  const { pushToast } = useToast();
  const [returns, setReturns] = useState<WholesalerReturnRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("ALL");
  const [reloadTick, setReloadTick] = useState(0);

  const [actionTarget, setActionTarget] = useState<{
    row: WholesalerReturnRow;
    action: "APPROVE_CREDIT" | "REJECT";
  } | null>(null);
  const [resolutionNote, setResolutionNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/wholesaler/returns")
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
  }, [reloadTick, pushToast]);

  async function submitResolution(e: React.FormEvent) {
    e.preventDefault();
    if (!actionTarget) return;
    if (actionTarget.action === "REJECT" && !resolutionNote.trim()) {
      pushToast("Please provide a reason for rejecting this claim", "error");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/wholesaler/returns/${actionTarget.row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: actionTarget.action,
          wholesalerNote: resolutionNote.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || "Failed to process return claim", "error");
        return;
      }
      pushToast(
        actionTarget.action === "APPROVE_CREDIT"
          ? `Credit Note ${data.returnRequest?.creditNoteNumber || ""} issued & Khata credited!`
          : "Return claim rejected",
        "success"
      );
      setActionTarget(null);
      setResolutionNote("");
      setReloadTick((t) => t + 1);
    } finally {
      setSubmitting(false);
    }
  }

  const pendingCount = returns.filter((r) => r.status === "PENDING").length;
  const creditedRows = returns.filter((r) => r.status === "CREDITED");
  const creditedSum = creditedRows.reduce(
    (s, r) => s + Number(r.creditAmount),
    0
  );
  const rejectedCount = returns.filter((r) => r.status === "REJECTED").length;

  const filtered = returns.filter((r) =>
    filter === "ALL" ? true : r.status === filter
  );

  if (loading) return <LoadingState label="Loading RMA & damage claims..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Returns, Damage Claims &amp; Credit Notes
        </h1>
        <p className="text-sm text-slate-600">
          Review retailer shortage/damage claims and auto-credit their Khata ledger with a GST Credit Note.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Claims"
          value={returns.length}
          icon={<RotateCcw className="h-5 w-5" />}
        />
        <StatCard
          label="Pending Review"
          value={pendingCount}
          tone={pendingCount > 0 ? "amber" : "emerald"}
        />
        <StatCard
          label="Credit Notes Issued"
          value={formatINR(creditedSum)}
          hint={`${creditedRows.length} claims credited`}
          tone="emerald"
        />
        <StatCard
          label="Rejected"
          value={rejectedCount}
          tone="default"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: "ALL", label: `All (${returns.length})` },
          { id: "PENDING", label: `Pending (${pendingCount})` },
          { id: "CREDITED", label: `Credited (${creditedRows.length})` },
          { id: "REJECTED", label: `Rejected (${rejectedCount})` },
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
          title="No return requests here"
          description="When retailers report damaged, expired, or short-delivered goods on delivered orders, they appear here for review."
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
                          {ret.creditNoteNumber}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      Buyer:{" "}
                      <span className="font-semibold text-slate-900">
                        {ret.shopkeeper.businessName}
                      </span>{" "}
                      ({ret.shopkeeper.city}) · Order{" "}
                      <span className="font-mono font-semibold">
                        {ret.order.orderNumber}
                      </span>{" "}
                      · Filed {formatDateTime(ret.createdAt)}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-[11px] uppercase tracking-wider text-slate-500">
                      Claim Value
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
                        <span className="font-semibold">Retailer Note:</span>{" "}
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
                          View Damage Photo / Proof
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </p>
                    )}
                    {ret.wholesalerNote && (
                      <p className="text-slate-900">
                        <span className="font-semibold">Resolution Note:</span>{" "}
                        {ret.wholesalerNote}
                      </p>
                    )}
                  </div>
                )}

                {ret.status === "PENDING" && (
                  <div className="flex flex-wrap justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setResolutionNote("");
                        setActionTarget({ row: ret, action: "REJECT" });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <XCircle className="h-4 w-4" />
                      Reject Claim
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResolutionNote("Approved after inspection");
                        setActionTarget({ row: ret, action: "APPROVE_CREDIT" });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Approve &amp; Issue Credit Note
                    </button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(actionTarget)}
        onClose={() => setActionTarget(null)}
        title={
          actionTarget?.action === "APPROVE_CREDIT"
            ? `Issue Credit Note (${formatINR(actionTarget.row.creditAmount)})`
            : "Reject Return Claim"
        }
        subtitle={
          actionTarget
            ? `${actionTarget.row.returnNumber} · ${actionTarget.row.shopkeeper.businessName}`
            : undefined
        }
        maxWidth="max-w-md"
      >
        <form onSubmit={submitResolution} className="space-y-4">
          {actionTarget?.action === "APPROVE_CREDIT" && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              Approving will automatically generate a GST Credit Note (`CN-...`)
              and reduce {actionTarget.row.shopkeeper.businessName}&apos;s
              outstanding Khata balance by{" "}
              <span className="font-bold">
                {formatINR(actionTarget.row.creditAmount)}
              </span>{" "}
              (or settle open orders FIFO).
            </div>
          )}

          <FormField
            label={
              actionTarget?.action === "REJECT"
                ? "Rejection Reason (Required)"
                : "Wholesaler Note (Optional)"
            }
          >
            <textarea
              rows={3}
              required={actionTarget?.action === "REJECT"}
              value={resolutionNote}
              onChange={(e) => setResolutionNote(e.target.value)}
              placeholder={
                actionTarget?.action === "REJECT"
                  ? "Explain why the claim could not be verified..."
                  : "Inspection details or credit note remarks..."
              }
              className={TEXTAREA_CLASS}
            />
          </FormField>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setActionTarget(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 ${
                actionTarget?.action === "APPROVE_CREDIT"
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-rose-600 hover:bg-rose-700"
              }`}
            >
              {submitting
                ? "Processing..."
                : actionTarget?.action === "APPROVE_CREDIT"
                  ? "Confirm & Credit Khata"
                  : "Confirm Reject"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
