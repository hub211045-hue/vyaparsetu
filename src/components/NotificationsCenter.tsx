"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, ExternalLink } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import { useToast } from "./ToastProvider";
import { Card, EmptyState, LoadingState, StatusBadge } from "./ui";

interface NotificationRow {
  id: string;
  type: string;
  title: string;
  message: string;
  linkUrl?: string | null;
  isRead: boolean;
  createdAt: string;
}

export function NotificationsCenter() {
  const { pushToast } = useToast();
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    fetch("/api/notifications?limit=60")
      .then((r) => r.json())
      .then((d) => {
        if (active) setNotifications(d.notifications ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  async function markRead(id?: string) {
    const res = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(id ? { id } : {}),
    });
    if (res.ok) {
      pushToast(
        id ? "Notification marked as read" : "All notifications marked as read",
        "success"
      );
      setReloadKey((k) => k + 1);
    }
  }

  if (loading) return <LoadingState label="Loading alerts & notifications..." />;

  const unread = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Notifications & Alerts</h1>
          <p className="text-sm text-slate-600">
            Real-time order confirmations, dispatch alerts, offers, and restock quotes ({unread} unread).
          </p>
        </div>
        {unread > 0 && (
          <button
            type="button"
            onClick={() => markRead()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
          >
            <CheckCheck className="h-4 w-4" />
            Mark All Read
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title="No notifications yet"
          description="Order updates, new arrivals, and trade messages will appear here."
        />
      ) : (
        <div className="space-y-2.5">
          {notifications.map((n) => (
            <Card
              key={n.id}
              className={`p-4 flex flex-wrap items-start justify-between gap-4 ${
                n.isRead ? "bg-white" : "border-[#0071e3]/30 bg-[#0071e3]/[0.05]"
              }`}
            >
              <div className="space-y-1 flex-1 min-w-[220px]">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={n.type} />
                  {!n.isRead && (
                    <span className="rounded-full bg-[#0071e3] px-2 py-0.5 text-[10px] font-bold text-white">
                      NEW
                    </span>
                  )}
                  <span className="text-xs text-slate-500">
                    {formatDateTime(n.createdAt)}
                  </span>
                </div>
                <p className="text-sm font-bold text-slate-900">{n.title}</p>
                <p className="text-xs text-slate-600">{n.message}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {n.linkUrl &&
                  n.linkUrl.startsWith("/") &&
                  !n.linkUrl.startsWith("//") && (
                  <Link
                    href={n.linkUrl}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Open
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                )}
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => markRead(n.id)}
                    className="rounded-lg bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-200"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
