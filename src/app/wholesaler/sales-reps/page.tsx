"use client";

import React, { useEffect, useState } from "react";
import { Users, Plus, MapPin, Trash2, UserPlus, KeyRound, CheckCircle2 } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { Card, EmptyState, LoadingState, Modal, StatusBadge } from "@/components/ui";

interface SalesRep {
  id: string;
  profileId?: string | null;
  fullName: string;
  phone: string;
  email?: string | null;
  employeeCode?: string | null;
  territory?: string | null;
  isActive: boolean;
  assignments: Array<{
    id: string;
    visitDay?: string | null;
    shopkeeper: { id: string; businessName: string; city: string };
  }>;
  _count: { visits: number; orders: number };
}

interface AcceptedShop {
  shopkeeper: { id: string; businessName: string; city: string };
}

export default function WholesalerSalesRepsPage() {
  const { pushToast } = useToast();
  const [reps, setReps] = useState<SalesRep[]>([]);
  const [shops, setShops] = useState<AcceptedShop[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  const [repModal, setRepModal] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [employeeCode, setEmployeeCode] = useState("");
  const [territory, setTerritory] = useState("");

  const [assignModalRepId, setAssignModalRepId] = useState<string | null>(null);
  const [assignShopId, setAssignShopId] = useState("");
  const [visitDay, setVisitDay] = useState("Monday");
  const [portalRep, setPortalRep] = useState<SalesRep | null>(null);
  const [portalEmail, setPortalEmail] = useState("");
  const [portalPassword, setPortalPassword] = useState("");
  const [savingPortal, setSavingPortal] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/wholesaler/sales-reps").then((r) => r.json()),
      fetch("/api/wholesaler/shopkeepers").then((r) => r.json()),
    ])
      .then(([rData, sData]) => {
        if (!active) return;
        setReps(rData.salesReps ?? []);
        const accepted = (sData.connections ?? []).filter(
          (c: { status: string }) => c.status === "ACCEPTED"
        );
        setShops(accepted);
        if (accepted.length > 0) setAssignShopId(accepted[0].shopkeeper.id);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  async function addRep(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/wholesaler/sales-reps", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fullName, phone, email, employeeCode, territory }),
    });
    const json = await res.json();
    if (res.ok) {
      pushToast("Sales representative added!", "success");
      setRepModal(false);
      setFullName("");
      setPhone("");
      setEmail("");
      setEmployeeCode("");
      setTerritory("");
      setReloadTick((t) => t + 1);
    } else {
      pushToast(json.error || "Failed", "error");
    }
  }

  async function deleteRep(id: string) {
    if (!confirm("Remove this sales representative?")) return;
    const res = await fetch(`/api/wholesaler/sales-reps/${id}`, { method: "DELETE" });
    if (res.ok) {
      pushToast("Sales rep removed", "success");
      setReloadTick((t) => t + 1);
    }
  }

  async function assignShop(e: React.FormEvent) {
    e.preventDefault();
    if (!assignModalRepId) return;
    const res = await fetch("/api/wholesaler/assignments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        salesRepId: assignModalRepId,
        shopkeeperId: assignShopId,
        visitDay,
      }),
    });
    if (res.ok) {
      pushToast("Shopkeeper beat assigned!", "success");
      setAssignModalRepId(null);
      setReloadTick((t) => t + 1);
    } else {
      pushToast("Failed to assign shopkeeper", "error");
    }
  }

  async function removeAssignment(assignmentId: string) {
    const res = await fetch(`/api/wholesaler/assignments?id=${assignmentId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      pushToast("Shop unassigned", "info");
      setReloadTick((t) => t + 1);
    }
  }

  async function saveRepPortal(e: React.FormEvent) {
    e.preventDefault();
    if (!portalRep) return;
    setSavingPortal(true);
    try {
      const res = await fetch(`/api/wholesaler/sales-reps/${portalRep.id}/portal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: portalEmail, password: portalPassword }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to enable rep login");
      pushToast(`Sales Rep portal credentials ready for ${portalEmail}!`, "success");
      setPortalRep(null);
      setPortalPassword("");
      setReloadTick((t) => t + 1);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", "error");
    } finally {
      setSavingPortal(false);
    }
  }

  if (loading) return <LoadingState label="Loading sales representatives..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Field Sales Representatives</h1>
          <p className="text-sm text-slate-600">
            Manage salesman beats, territory assignments, and order collection performance.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRepModal(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0071e3] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
        >
          <Plus className="h-4 w-4" />
          Add Salesman
        </button>
      </div>

      {reps.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No field salesmen added"
          description="Add your sales representatives to assign kirana store beats and log store visits."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {reps.map((r) => (
            <Card key={r.id} className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">{r.fullName}</h3>
                    {r.employeeCode && (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-mono text-slate-600">
                        {r.employeeCode}
                      </span>
                    )}
                    <StatusBadge status={r.isActive ? "ACTIVE" : "SUSPENDED"} />
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Ph: {r.phone}
                    {r.territory ? ` · Territory: ${r.territory}` : ""}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => deleteRep(r.id)}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:text-rose-600"
                  title="Remove rep"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-semibold text-slate-700">
                <div className="flex items-center gap-4">
                  <span>Visits Logged: {r._count.visits}</span>
                  <span>Field Orders: {r._count.orders}</span>
                </div>
                <div className="flex items-center gap-2">
                  {r.profileId && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                      <CheckCircle2 className="h-3 w-3" />
                      Login Active
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setPortalRep(r);
                      setPortalEmail(r.email || "");
                      setPortalPassword("");
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0071e3] hover:bg-slate-50"
                  >
                    <KeyRound className="h-3 w-3" />
                    {r.profileId ? "Reset Rep Login" : "Enable App Login"}
                  </button>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Assigned Shops ({r.assignments.length})
                  </p>
                  {shops.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setAssignModalRepId(r.id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071e3] hover:underline"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Assign Store
                    </button>
                  )}
                </div>

                {r.assignments.length === 0 ? (
                  <p className="text-xs text-slate-400">No kirana stores assigned yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {r.assignments.map((a) => (
                      <span
                        key={a.id}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0071e3]/[0.08] border border-[#0071e3]/20 px-2.5 py-1 text-xs text-[#1d1d1f]"
                      >
                        <MapPin className="h-3 w-3 text-[#0071e3]" />
                        {a.shopkeeper.businessName}
                        {a.visitDay ? ` (${a.visitDay})` : ""}
                        <button
                          type="button"
                          onClick={() => removeAssignment(a.id)}
                          className="ml-1 text-teal-700 hover:text-rose-700 font-bold"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={repModal}
        onClose={() => setRepModal(false)}
        title="Add Field Sales Representative"
      >
        <form onSubmit={addRep} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Full Name *
            </label>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phone *
              </label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Employee Code
              </label>
              <input
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value)}
                placeholder="SR-104"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Territory / Beat Zone
            </label>
            <input
              value={territory}
              onChange={(e) => setTerritory(e.target.value)}
              placeholder="e.g. Palasia & Vijay Nagar Market"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setRepModal(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white"
            >
              Save Salesman
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(assignModalRepId)}
        onClose={() => setAssignModalRepId(null)}
        title="Assign Shopkeeper Beat"
      >
        <form onSubmit={assignShop} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Connected Shopkeeper *
            </label>
            <select
              value={assignShopId}
              onChange={(e) => setAssignShopId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {shops.map((s) => (
                <option key={s.shopkeeper.id} value={s.shopkeeper.id}>
                  {s.shopkeeper.businessName} ({s.shopkeeper.city})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Weekly Beat Day
            </label>
            <select
              value={visitDay}
              onChange={(e) => setVisitDay(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map(
                (d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                )
              )}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAssignModalRepId(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white"
            >
              Assign Store
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(portalRep)}
        onClose={() => setPortalRep(null)}
        title={`Field Rep App Login · ${portalRep?.fullName ?? ""}`}
        subtitle="Creates or updates dedicated Field Sales Rep credentials (/sales-rep) scoped strictly to your shops"
      >
        <form onSubmit={saveRepPortal} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Rep Login Email *
            </label>
            <input
              type="email"
              required
              value={portalEmail}
              onChange={(e) => setPortalEmail(e.target.value)}
              placeholder="rep@company.com"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Set / Reset Password * (min 6 chars)
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={portalPassword}
              onChange={(e) => setPortalPassword(e.target.value)}
              placeholder="Temporary or assigned password"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPortalRep(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingPortal}
              className="rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005bb5]"
            >
              {savingPortal ? "Saving Credentials..." : "Save Rep Login"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
