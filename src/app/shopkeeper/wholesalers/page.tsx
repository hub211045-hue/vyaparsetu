"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Building2, Check, UserPlus, Star, ArrowRight } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { Card, EmptyState, LoadingState, Modal, StatusBadge } from "@/components/ui";

interface WholesalerCard {
  id: string;
  businessName: string;
  city: string;
  state: string;
  phone: string;
  description?: string | null;
  verificationStatus: string;
  _count: { products: number };
  reviewsReceived: Array<{ rating: number }>;
}

interface ConnRow {
  id: string;
  status: string;
  initiatedBy: string;
  wholesaler: WholesalerCard;
}

export default function ShopkeeperWholesalersPage() {
  const { pushToast } = useToast();
  const [connections, setConnections] = useState<ConnRow[]>([]);
  const [discoverable, setDiscoverable] = useState<WholesalerCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  const [reviewTarget, setReviewTarget] = useState<WholesalerCard | null>(null);
  const [rating, setRating] = useState("5");
  const [comment, setComment] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/shopkeeper/wholesalers")
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        setConnections(d.connections ?? []);
        setDiscoverable(d.discoverableWholesalers ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  async function requestConnection(targetBusinessId: string) {
    const res = await fetch("/api/shopkeeper/wholesalers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetBusinessId }),
    });
    const json = await res.json();
    if (res.ok) {
      pushToast("Connection request sent to wholesaler!", "success");
      setReloadTick((t) => t + 1);
    } else {
      pushToast(json.error || "Request failed", "error");
    }
  }

  async function respondInvite(connectionId: string, status: "ACCEPTED" | "REJECTED") {
    const res = await fetch("/api/shopkeeper/wholesalers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ connectionId, status }),
    });
    if (res.ok) {
      pushToast(`Invite ${status.toLowerCase()}!`, "success");
      setReloadTick((t) => t + 1);
    }
  }

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewTarget) return;
    const res = await fetch("/api/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        businessId: reviewTarget.id,
        rating: Number(rating),
        comment,
      }),
    });
    if (res.ok) {
      pushToast("Supplier rating saved!", "success");
      setReviewTarget(null);
      setComment("");
      setReloadTick((t) => t + 1);
    }
  }

  function avgRating(reviews: Array<{ rating: number }>) {
    if (!reviews.length) return "New";
    const avg = reviews.reduce((a, b) => a + b.rating, 0) / reviews.length;
    return `${avg.toFixed(1)} (${reviews.length})`;
  }

  if (loading) return <LoadingState label="Loading wholesaler directory..." />;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Wholesalers &amp; Supplier Directory</h1>
        <p className="text-sm text-slate-600">
          Connect with verified FMCG wholesalers to unlock confidential B2B rates, bulk schemes, and direct ordering.
        </p>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900">My Wholesale Connections</h2>
        {connections.length === 0 ? (
          <EmptyState
            icon={<Building2 className="h-6 w-6" />}
            title="No connected wholesalers yet"
            description="Request access from any verified distributor below to browse their private catalogue."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {connections.map((c) => (
              <Card key={c.id} className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {c.wholesaler.businessName}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {c.wholesaler.city}, {c.wholesaler.state} · Ph: {c.wholesaler.phone}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {c.wholesaler._count.products} SKUs · Rating:{" "}
                      <span className="font-semibold text-amber-700">
                        {avgRating(c.wholesaler.reviewsReceived)}
                      </span>
                    </p>
                  </div>
                  <StatusBadge status={c.status} />
                </div>

                {c.wholesaler.description && (
                  <p className="text-xs text-slate-600 line-clamp-2">
                    {c.wholesaler.description}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {c.status === "ACCEPTED" && (
                    <>
                      <Link
                        href={`/shopkeeper/catalogue?wholesalerId=${c.wholesaler.id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0071e3] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
                      >
                        Open Private Catalogue
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setReviewTarget(c.wholesaler)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Star className="h-3.5 w-3.5 text-amber-500" />
                        Rate Supplier
                      </button>
                    </>
                  )}
                  {c.status === "PENDING" && c.initiatedBy === "WHOLESALER" && (
                    <button
                      type="button"
                      onClick={() => respondInvite(c.id, "ACCEPTED")}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0071e3] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Accept Invite
                    </button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {discoverable.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900">Verified Distributors Available to Connect</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {discoverable.map((w) => (
              <Card key={w.id} className="p-5 flex flex-col justify-between space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">{w.businessName}</span>
                    <StatusBadge status={w.verificationStatus} />
                  </div>
                  <p className="text-xs text-slate-600">
                    {w.city}, {w.state} · {w._count.products} SKUs
                  </p>
                  {w.description && (
                    <p className="text-xs text-slate-500 line-clamp-2">{w.description}</p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => requestConnection(w.id)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Request Catalogue Access
                </button>
              </Card>
            ))}
          </div>
        </div>
      )}

      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={`Rate ${reviewTarget?.businessName ?? ""}`}
      >
        <form onSubmit={submitReview} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Rating (1 to 5 Stars)
            </label>
            <select
              value={rating}
              onChange={(e) => setRating(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} Stars
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Feedback Comment
            </label>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Timely dispatch, fresh stock..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReviewTarget(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white"
            >
              Save Rating
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
