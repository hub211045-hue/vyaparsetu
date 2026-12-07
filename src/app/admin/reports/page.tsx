"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { formatDate } from "@/lib/utils";
import { useToast } from "@/components/ToastProvider";
import { Card, EmptyState, LoadingState, Modal, StatusBadge } from "@/components/ui";

interface ComplaintRow {
  id: string;
  subject: string;
  category: string;
  description: string;
  status: string;
  adminNote?: string | null;
  createdAt: string;
  reporter: {
    fullName: string;
    email: string;
    role: string;
    business?: { businessName: string; city: string } | null;
  };
  reportedBusiness?: { businessName: string } | null;
}

export default function AdminReportsPage() {
  const { pushToast } = useToast();
  const [complaints, setComplaints] = useState<ComplaintRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  const [editing, setEditing] = useState<ComplaintRow | null>(null);
  const [status, setStatus] = useState("RESOLVED");
  const [adminNote, setAdminNote] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/complaints")
      .then((r) => r.json())
      .then((d) => {
        if (active) setComplaints(d.complaints ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  async function resolveComplaint(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const res = await fetch(`/api/complaints/${editing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, adminNote }),
    });
    if (res.ok) {
      pushToast(`Ticket updated to ${status}`, "success");
      setEditing(null);
      setAdminNote("");
      setReloadTick((t) => t + 1);
    } else {
      pushToast("Update failed", "error");
    }
  }

  if (loading) return <LoadingState label="Loading support tickets & disputes..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Support Tickets &amp; Trade Disputes</h1>
        <p className="text-sm text-slate-600">
          Review wholesaler/shopkeeper issues, attach resolution remarks, and close cases cleanly.
        </p>
      </div>

      {complaints.length === 0 ? (
        <EmptyState
          icon={<AlertCircle className="h-6 w-6" />}
          title="No disputes or support tickets"
          description="All reported platform queries have been addressed."
        />
      ) : (
        <div className="space-y-3.5">
          {complaints.map((c) => (
            <Card key={c.id} className="p-5 flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 flex-1 min-w-[240px]">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={c.status} />
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                    {c.category}
                  </span>
                  <span className="text-xs text-slate-400">{formatDate(c.createdAt)}</span>
                </div>
                <h3 className="text-base font-bold text-slate-900">{c.subject}</h3>
                <p className="text-xs text-slate-600">
                  Reported by:{" "}
                  <strong>{c.reporter.business?.businessName || c.reporter.fullName}</strong> (
                  {c.reporter.role})
                  {c.reportedBusiness ? ` · Against: ${c.reportedBusiness.businessName}` : ""}
                </p>
                <p className="text-xs text-slate-700 pt-1">{c.description}</p>
                {c.adminNote && (
                  <p className="rounded-lg bg-[#0071e3]/[0.08] border border-[#0071e3]/20 px-3 py-2 text-xs text-[#0071e3] mt-1">
                    <strong>Admin Note:</strong> {c.adminNote}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setEditing(c);
                  setStatus(c.status === "OPEN" ? "RESOLVED" : c.status);
                  setAdminNote(c.adminNote || "Verified and resolved by Admin team.");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors shrink-0"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Update / Resolve
              </button>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Resolve Ticket · ${editing?.subject ?? ""}`}
      >
        <form onSubmit={resolveComplaint} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Resolution Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="OPEN">Open</option>
              <option value="IN_REVIEW">In Review</option>
              <option value="RESOLVED">Resolved</option>
              <option value="DISMISSED">Dismissed</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Resolution Remark
            </label>
            <textarea
              rows={3}
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white"
            >
              Save Decision
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
