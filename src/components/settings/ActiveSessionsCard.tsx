"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Monitor, ShieldCheck, LogOut, RefreshCw } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { formatDateTime } from "@/lib/utils";
import { useToast } from "../ToastProvider";
import { Card, StatusBadge } from "../ui";

interface UserSessionRow {
  id: string;
  ipAddress: string | null;
  deviceLabel: string;
  lastActiveAt: string;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

interface SessionsResponse {
  currentSessionId: string;
  lastLoginAt: string | null;
  loginCount: number;
  sessions: UserSessionRow[];
}

export function ActiveSessionsCard() {
  const { pushToast } = useToast();
  const [data, setData] = useState<SessionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchSessions = useCallback(async () => {
    try {
      const res = await apiRequest<SessionsResponse>("/api/auth/sessions");
      setData(res);
    } catch {
      // Handled gracefully if session expired
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshSessions = useCallback(async () => {
    setLoading(true);
    await fetchSessions();
  }, [fetchSessions]);

  useEffect(() => {
    let active = true;
    apiRequest<SessionsResponse>("/api/auth/sessions")
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleRevoke(id: string) {
    setBusyId(id);
    try {
      await apiRequest(`/api/auth/sessions?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      pushToast("Session signed out cleanly", "success");
      await refreshSessions();
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Unable to revoke session",
        "error"
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleRevokeOthers() {
    setBusyId("others");
    try {
      const res = await apiRequest<{ revoked: number }>(
        "/api/auth/sessions?scope=others",
        { method: "DELETE" }
      );
      pushToast(
        res.revoked > 0
          ? `Signed out ${res.revoked} other device session(s)`
          : "No other active sessions found",
        "success"
      );
      await refreshSessions();
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Unable to sign out other sessions",
        "error"
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card className="p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.08] pb-4">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-[#1d1d1f]">
            <ShieldCheck className="h-4 w-4 text-[#0071e3]" />
            Saved Login Sessions &amp; Security History
          </h2>
          <p className="text-xs text-[#6e6e73] mt-0.5 tabular-nums">
            {data
              ? `Total verified logins: ${data.loginCount} · Last sign-in: ${formatDateTime(data.lastLoginAt)}`
              : "Loading live database session records..."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={refreshSessions}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleRevokeOthers}
            disabled={busyId === "others"}
            className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-60"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out Other Devices
          </button>
        </div>
      </div>

      {loading && !data ? (
        <p className="text-xs text-[#6e6e73]">Fetching login records...</p>
      ) : !data || data.sessions.length === 0 ? (
        <p className="text-xs text-[#6e6e73]">No session records stored yet.</p>
      ) : (
        <div className="space-y-2.5">
          {data.sessions.map((s) => {
            const isCurrent = s.id === data.currentSessionId;
            const isRevoked = Boolean(s.revokedAt);
            const isExpired = new Date(s.expiresAt) <= new Date();
            const badge = isRevoked
              ? "CANCELLED"
              : isExpired
                ? "EXPIRED"
                : "ACTIVE";

            return (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/[0.08] bg-[#f5f5f7]/60 px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-start gap-2.5">
                  <Monitor className="h-4 w-4 text-[#6e6e73] mt-0.5 shrink-0" />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#1d1d1f]">
                        {s.deviceLabel}
                      </span>
                      {isCurrent && (
                        <span className="rounded-full bg-[#0071e3]/12 px-2 py-0.5 text-[10px] font-semibold text-[#0071e3]">
                          Current Session
                        </span>
                      )}
                      <StatusBadge status={badge} />
                    </div>
                    <p className="text-[11px] text-[#6e6e73] mt-0.5 tabular-nums">
                      IP: {s.ipAddress || "Direct"} · Signed in:{" "}
                      {formatDateTime(s.createdAt)} · Last active:{" "}
                      {formatDateTime(s.lastActiveAt)}
                    </p>
                  </div>
                </div>

                {!isCurrent && !isRevoked && !isExpired && (
                  <button
                    type="button"
                    disabled={busyId === s.id}
                    onClick={() => handleRevoke(s.id)}
                    className="rounded-full border border-black/[0.1] bg-white px-3 py-1 text-[11px] font-medium text-[#1d1d1f] transition-colors hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 disabled:opacity-50"
                  >
                    {busyId === s.id ? "Revoking..." : "Revoke"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
