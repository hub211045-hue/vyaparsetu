"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck, Check, X } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { Card, EmptyState, LoadingState, StatusBadge } from "@/components/ui";

interface VerifyBiz {
  id: string;
  businessName: string;
  type: string;
  gstNumber?: string | null;
  licenseNumber?: string | null;
  address: string;
  city: string;
  state: string;
  pincode: string;
  verificationStatus: string;
  ownerProfile: { fullName: string; email: string; phone: string };
}

export default function AdminVerificationPage() {
  const { pushToast } = useToast();
  const [pending, setPending] = useState<VerifyBiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/businesses?verificationStatus=PENDING")
      .then((r) => r.json())
      .then((d) => {
        if (active) setPending(d.businesses ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  async function decide(id: string, verificationStatus: "VERIFIED" | "REJECTED") {
    const res = await fetch(`/api/admin/businesses/${id}/verify`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ verificationStatus }),
    });
    if (res.ok) {
      pushToast(`Business ${verificationStatus.toLowerCase()}!`, "success");
      setReloadTick((t) => t + 1);
    }
  }

  if (loading) return <LoadingState label="Loading KYC verification queue..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">KYC &amp; Business Verification Queue</h1>
        <p className="text-sm text-slate-600">
          Audit GSTIN, FSSAI licenses, and physical mandi/store addresses before granting Verified Partner status.
        </p>
      </div>

      {pending.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="h-6 w-6" />}
          title="Verification queue is clear!"
          description="No pending wholesaler or shopkeeper verification applications remain."
        />
      ) : (
        <div className="space-y-4">
          {pending.map((b) => (
            <Card key={b.id} className="p-5 flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <StatusBadge status={b.type} />
                  <StatusBadge status={b.verificationStatus} />
                </div>
                <h3 className="text-lg font-bold text-slate-900">{b.businessName}</h3>
                <p className="text-xs text-slate-600">
                  Applicant: {b.ownerProfile.fullName} ({b.ownerProfile.email} ·{" "}
                  {b.ownerProfile.phone})
                </p>
                <p className="text-xs text-slate-600">
                  Address: {b.address}, {b.city}, {b.state} - {b.pincode}
                </p>
                <p className="text-xs font-mono text-slate-500">
                  GSTIN: {b.gstNumber || "Not Provided"} · License:{" "}
                  {b.licenseNumber || "Not Provided"}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => decide(b.id, "VERIFIED")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
                >
                  <Check className="h-4 w-4" />
                  Verify Business
                </button>
                <button
                  type="button"
                  onClick={() => decide(b.id, "REJECTED")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <X className="h-4 w-4" />
                  Reject
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
