"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Search, ShieldAlert, CheckCircle2 } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { formatDateTime } from "@/lib/utils";
import { useToast } from "@/components/ToastProvider";
import { Card, LoadingState, StatusBadge } from "@/components/ui";

interface UserRow {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  role: string;
  status: string;
  isVerified: boolean;
  lastLoginAt?: string | null;
  loginCount?: number;
  _count?: { sessions: number };
  business?: {
    id: string;
    businessName: string;
    city: string;
    verificationStatus: string;
  } | null;
}

export default function AdminUsersPage() {
  const { pushToast } = useToast();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [query, setQuery] = useState("");

  const loadUsers = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (roleFilter !== "ALL") params.set("role", roleFilter);
      const data = await apiRequest<{ users: UserRow[] }>(
        `/api/admin/users?${params.toString()}`
      );
      setUsers(data.users ?? []);
    } finally {
      setLoading(false);
    }
  }, [roleFilter]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  async function setAccountStatus(profileId: string, status: "ACTIVE" | "SUSPENDED") {
    try {
      await apiRequest("/api/admin/users", {
        method: "PATCH",
        body: { profileId, status },
      });
      pushToast(`Account updated to ${status}`, "success");
      await loadUsers();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", "error");
    }
  }

  const filtered = users.filter((u) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      u.fullName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.business?.businessName || "").toLowerCase().includes(q)
    );
  });

  if (loading) return <LoadingState label="Loading platform accounts..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Users &amp; Account Governance
        </h1>
        <p className="text-sm text-slate-600">
          Review registered Wholesalers, Shopkeepers, Admin operators, and live login sessions.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {["ALL", "WHOLESALER", "SHOPKEEPER", "ADMIN"].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                roleFilter === r
                  ? "bg-[#0071e3] text-white"
                  : "bg-white border border-slate-200 text-slate-700"
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, email, business..."
            className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs"
          />
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">User / Contact</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Business Firm</th>
                <th className="px-4 py-3">Login Activity</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <p className="font-bold text-slate-900">{u.fullName}</p>
                    <p className="text-slate-500">
                      {u.email} · {u.phone}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={u.role} />
                  </td>
                  <td className="px-4 py-3">
                    {u.business ? (
                      <div>
                        <p className="font-semibold text-slate-800">
                          {u.business.businessName}
                        </p>
                        <p className="text-slate-500">
                          {u.business.city} · {u.business.verificationStatus}
                        </p>
                      </div>
                    ) : (
                      <span className="text-slate-400">Platform Operator</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    <p className="font-semibold text-slate-800">
                      {u.loginCount ?? 0} login(s) · {u._count?.sessions ?? 0} active
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Last: {formatDateTime(u.lastLoginAt)}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={u.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    {u.role !== "ADMIN" &&
                      (u.status === "ACTIVE" ? (
                        <button
                          type="button"
                          onClick={() => setAccountStatus(u.id, "SUSPENDED")}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <ShieldAlert className="h-3.5 w-3.5" />
                          Suspend
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setAccountStatus(u.id, "ACTIVE")}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0071e3]/12 px-2.5 py-1 font-semibold text-[#0071e3]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Activate
                        </button>
                      ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
