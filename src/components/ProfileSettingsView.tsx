"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Save, LifeBuoy } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { formatDate } from "@/lib/utils";
import { useToast } from "./ToastProvider";
import {
  PincodeLocationPicker,
  type LocationFormValues,
} from "./location/PincodeLocationPicker";
import { ActiveSessionsCard } from "./settings/ActiveSessionsCard";
import { TwoFactorSecurityCard } from "./settings/TwoFactorSecurityCard";
import {
  Card,
  FormField,
  INPUT_CLASS,
  LoadingState,
  SELECT_CLASS,
  StatusBadge,
  TEXTAREA_CLASS,
} from "./ui";

interface ProfileResponse {
  profile: {
    id: string;
    email: string;
    fullName: string;
    phone: string;
    role: string;
    status: string;
    isVerified: boolean;
    lastLoginAt?: string | null;
    loginCount?: number;
  };
  business: {
    id: string;
    businessName: string;
    gstNumber?: string | null;
    licenseNumber?: string | null;
    description?: string | null;
    address: string;
    locality?: string | null;
    city: string;
    state: string;
    pincode: string;
    latitude?: number | null;
    longitude?: number | null;
    deliveryRadiusKm?: number | null;
    serviceablePincodes?: string[];
    verificationStatus: string;
    minimumOrderValue: number;
    upiId?: string | null;
    upiDisplayName?: string | null;
  } | null;
}

interface ComplaintItem {
  id: string;
  subject: string;
  category: string;
  description: string;
  status: string;
  adminNote?: string | null;
  createdAt: string;
}

export function ProfileSettingsView() {
  const { pushToast } = useToast();
  const [data, setData] = useState<ProfileResponse | null>(null);
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [gstNumber, setGstNumber] = useState("");
  const [licenseNumber, setLicenseNumber] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState<LocationFormValues>({
    address: "",
    locality: "",
    city: "",
    state: "",
    pincode: "",
    latitude: null,
    longitude: null,
    deliveryRadiusKm: null,
    serviceablePincodes: [],
  });
  const [minimumOrderValue, setMinimumOrderValue] = useState("0");
  const [upiId, setUpiId] = useState("");
  const [upiDisplayName, setUpiDisplayName] = useState("");

  function patchLocation(patch: Partial<LocationFormValues>) {
    setLocation((prev) => ({ ...prev, ...patch }));
  }

  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("GENERAL");
  const [ticketDesc, setTicketDesc] = useState("");
  const [submittingTicket, setSubmittingTicket] = useState(false);

  const loadSettings = useCallback(async () => {
    try {
      const [me, cmp] = await Promise.all([
        apiRequest<ProfileResponse>("/api/auth/me"),
        apiRequest<{ complaints?: ComplaintItem[] }>("/api/complaints"),
      ]);
      setData(me);
      setComplaints(cmp.complaints ?? []);
      if (me.profile) {
        setFullName(me.profile.fullName || "");
        setPhone(me.profile.phone || "");
      }
      if (me.business) {
        setBusinessName(me.business.businessName || "");
        setGstNumber(me.business.gstNumber || "");
        setLicenseNumber(me.business.licenseNumber || "");
        setDescription(me.business.description || "");
        setLocation({
          address: me.business.address || "",
          locality: me.business.locality || "",
          city: me.business.city || "",
          state: me.business.state || "",
          pincode: me.business.pincode || "",
          latitude: me.business.latitude ?? null,
          longitude: me.business.longitude ?? null,
          deliveryRadiusKm: me.business.deliveryRadiusKm ?? null,
          serviceablePincodes: me.business.serviceablePincodes ?? [],
        });
        setMinimumOrderValue(String(me.business.minimumOrderValue ?? 0));
        setUpiId(me.business.upiId || "");
        setUpiDisplayName(me.business.upiDisplayName || "");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const canEditBusiness =
        Boolean(data?.business) &&
        data?.profile.role !== "ADMIN" &&
        data?.profile.role !== "SALES_REP";

      await apiRequest("/api/auth/me", {
        method: "PATCH",
        body: {
          fullName,
          phone,
          ...(canEditBusiness
            ? {
                businessName,
                gstNumber,
                licenseNumber,
                description,
                address: location.address,
                locality: location.locality,
                city: location.city,
                state: location.state,
                pincode: location.pincode,
                latitude: location.latitude,
                longitude: location.longitude,
                ...(data?.profile.role === "WHOLESALER"
                  ? {
                      deliveryRadiusKm: location.deliveryRadiusKm ?? null,
                      serviceablePincodes: location.serviceablePincodes ?? [],
                      upiId: upiId.trim() || undefined,
                      upiDisplayName: upiDisplayName.trim() || undefined,
                    }
                  : {}),
                minimumOrderValue: Number(minimumOrderValue) || 0,
              }
            : {}),
        },
      });
      pushToast("Profile & business settings saved", "success");
      await loadSettings();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  }

  async function submitTicket(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingTicket(true);
    try {
      await apiRequest("/api/complaints", {
        method: "POST",
        body: { subject, category, description: ticketDesc },
      });
      pushToast("Support request sent to Admin team", "success");
      setSubject("");
      setTicketDesc("");
      await loadSettings();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to submit", "error");
    } finally {
      setSubmittingTicket(false);
    }
  }

  if (loading || !data) return <LoadingState label="Loading settings..." />;

  const isAdmin = data.profile.role === "ADMIN";
  const isSalesRep = data.profile.role === "SALES_REP";
  const canEditBusiness = Boolean(data.business) && !isAdmin && !isSalesRep;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {isSalesRep ? "Field Representative Settings" : "Account & Business Settings"}
        </h1>
        <p className="text-sm text-slate-600">
          Update trade credentials, contact details, active login sessions, or contact platform support.
        </p>
      </div>

      <form onSubmit={saveProfile}>
        <Card className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Profile &amp; KYC Details
              </h2>
              <p className="text-xs text-slate-500">Email: {data.profile.email}</p>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={data.profile.role} />
              {data.business && <StatusBadge status={data.business.verificationStatus} />}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Full Name">
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className={INPUT_CLASS}
              />
            </FormField>
            <FormField label="Phone Number">
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                className={INPUT_CLASS}
              />
            </FormField>

            {isSalesRep && data.business && (
              <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                <p className="font-semibold text-slate-900">
                  Assigned Wholesaler: {data.business.businessName}
                </p>
                <p className="mt-0.5 text-slate-500">
                  {data.business.city}, {data.business.state} • Firm profile &amp; UPI settings are managed by your Wholesaler admin.
                </p>
              </div>
            )}

            {canEditBusiness && (
              <>
                <FormField label="Business / Firm Name">
                  <input
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    required
                    className={INPUT_CLASS}
                  />
                </FormField>
                <FormField label="GST Number (Optional)">
                  <input
                    value={gstNumber}
                    onChange={(e) => setGstNumber(e.target.value)}
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </FormField>
                <FormField label="FSSAI / Trade License (Optional)">
                  <input
                    value={licenseNumber}
                    onChange={(e) => setLicenseNumber(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </FormField>
                {data.profile.role === "WHOLESALER" && (
                  <>
                    <FormField label="Minimum Order Value (INR)">
                      <input
                        type="number"
                        min="0"
                        value={minimumOrderValue}
                        onChange={(e) => setMinimumOrderValue(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </FormField>
                    <FormField label="Business UPI ID (For Khata QR Settlements)">
                      <input
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        placeholder="e.g. wholesale@okicici"
                        className={`${INPUT_CLASS} font-mono`}
                      />
                    </FormField>
                    <FormField label="UPI Payee Display Name">
                      <input
                        value={upiDisplayName}
                        onChange={(e) => setUpiDisplayName(e.target.value)}
                        placeholder="e.g. Shree Laxmi Trading Co"
                        className={INPUT_CLASS}
                      />
                    </FormField>
                  </>
                )}
                <div className="sm:col-span-2">
                  <PincodeLocationPicker
                    value={location}
                    onPatch={patchLocation}
                    showDeliveryConfig={data.profile.role === "WHOLESALER"}
                    addressLabel="Street Address / Market Yard"
                  />
                </div>
                <FormField label="About Your Business" className="sm:col-span-2">
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className={TEXTAREA_CLASS}
                  />
                </FormField>
              </>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0071e3] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#005bb5] disabled:opacity-60 transition-colors"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </Card>
      </form>

      <TwoFactorSecurityCard />

      <ActiveSessionsCard />

      {!isAdmin && !isSalesRep && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="p-5 sm:p-6">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <LifeBuoy className="h-4 w-4 text-[#0071e3]" />
              Raise Support Ticket / Dispute
            </h2>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Report billing issues, damaged dispatches, or account verification requests directly to platform admins.
            </p>
            <form onSubmit={submitTicket} className="space-y-3">
              <FormField label="Subject">
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  required
                  placeholder="e.g. Verification or dispatch query"
                  className={INPUT_CLASS}
                />
              </FormField>
              <FormField label="Category">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className={SELECT_CLASS}
                >
                  <option value="GENERAL">General Query</option>
                  <option value="ORDER_DISPUTE">Order / Delivery Dispute</option>
                  <option value="PRICING_ISSUE">Pricing / Invoice Issue</option>
                  <option value="VERIFICATION">Verification / KYC</option>
                </select>
              </FormField>
              <FormField label="Description">
                <textarea
                  rows={3}
                  value={ticketDesc}
                  onChange={(e) => setTicketDesc(e.target.value)}
                  required
                  placeholder="Describe the details cleanly..."
                  className={TEXTAREA_CLASS}
                />
              </FormField>
              <button
                type="submit"
                disabled={submittingTicket}
                className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
              >
                {submittingTicket ? "Submitting..." : "Submit Ticket"}
              </button>
            </form>
          </Card>

          <Card className="p-5 sm:p-6 space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              Your Support History
            </h2>
            {complaints.length === 0 ? (
              <p className="text-xs text-slate-500">No support tickets filed.</p>
            ) : (
              <div className="space-y-3">
                {complaints.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-slate-200 p-3 space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">{c.subject}</span>
                      <StatusBadge status={c.status} />
                    </div>
                    <p className="text-slate-600">{c.description}</p>
                    {c.adminNote && (
                      <p className="rounded-lg bg-[#0071e3]/[0.08] border border-[#0071e3]/20 p-2 text-[#1d1d1f]">
                        <strong>Admin Note:</strong> {c.adminNote}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-400">
                      {c.category} · {formatDate(c.createdAt)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
