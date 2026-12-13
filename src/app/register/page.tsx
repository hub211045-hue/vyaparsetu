"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Building2, Store, ArrowRight, CheckCircle2 } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { useToast } from "@/components/ToastProvider";
import { FormField, INPUT_CLASS, LoadingState } from "@/components/ui";

function RegisterFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { pushToast } = useToast();

  const initialRole =
    searchParams.get("role") === "WHOLESALER" ? "WHOLESALER" : "SHOPKEEPER";

  const [role, setRole] = useState<"WHOLESALER" | "SHOPKEEPER">(initialRole);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [gstNumber, setGstNumber] = useState("");
  const [licenseNumber, setLicenseNumber] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [pincode, setPincode] = useState("");
  const [googleOnboarding, setGoogleOnboarding] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const isGoogleMode = searchParams.get("google") === "1";

  useEffect(() => {
    if (!isGoogleMode) return;
    let active = true;
    apiRequest<{ email: string; name: string }>("/api/auth/google/onboarding")
      .then((res) => {
        if (!active) return;
        setEmail(res.email);
        if (res.name) setFullName((prev) => prev || res.name);
        setGoogleOnboarding(true);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Google onboarding expired");
        }
      });
    return () => {
      active = false;
    };
  }, [isGoogleMode]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const data = await apiRequest<{ redirectTo: string }>("/api/auth/register", {
        method: "POST",
        body: {
          role,
          fullName,
          email,
          phone,
          ...(googleOnboarding ? { googleOnboarding: true } : { password }),
          businessName,
          gstNumber,
          licenseNumber,
          address,
          city,
          state,
          pincode,
        },
      });
      pushToast("Business registered! Redirecting to dashboard...", "success");
      router.push(data.redirectTo);
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Registration failed";
      setError(msg);
      pushToast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-10 flex-1 w-full">
      <div className="rounded-3xl border border-black/[0.08] bg-white p-6 sm:p-8 shadow-[0_24px_60px_rgba(20,24,31,0.08)] space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {googleOnboarding
              ? "Complete Your Business Profile"
              : "Create Your VyaparSetu Business Account"}
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            {googleOnboarding
              ? "Your Google email is verified. Choose your role and enter business details to activate your portal."
              : "Select whether you operate as a wholesale distributor or retail kirana store."}
          </p>
        </div>

        {googleOnboarding ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
            <span>
              Google Verified Email: <strong>{email}</strong>
            </span>
          </div>
        ) : (
          <div className="space-y-3">
            <GoogleAuthButton label="Sign up with Google" />
            <div className="relative flex items-center py-0.5">
              <div className="flex-grow border-t border-black/[0.08]" />
              <span className="mx-3 shrink-0 text-[11px] font-medium uppercase tracking-wider text-[#86868b]">
                or register with email
              </span>
              <div className="flex-grow border-t border-black/[0.08]" />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setRole("SHOPKEEPER")}
            className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-all ${
              role === "SHOPKEEPER"
                ? "border-[#0071e3] bg-[#0071e3]/[0.07] ring-2 ring-[#0071e3]/20"
                : "border-black/[0.08] hover:border-stone-400"
            }`}
          >
            <Store className="h-5 w-5 text-[#0071e3] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-slate-900">Kirana / Shopkeeper</p>
              <p className="text-xs text-slate-600 mt-0.5">
                Order from distributors, receive offers, request stock quotes
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setRole("WHOLESALER")}
            className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-all ${
              role === "WHOLESALER"
                ? "border-[#0071e3] bg-[#0071e3]/[0.07] ring-2 ring-[#0071e3]/20"
                : "border-black/[0.08] hover:border-stone-400"
            }`}
          >
            <Building2 className="h-5 w-5 text-[#0071e3] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-slate-900">Wholesale Distributor</p>
              <p className="text-xs text-slate-600 mt-0.5">
                Manage catalogues, orders, salesmen, khata &amp; dispatch
              </p>
            </div>
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Owner Full Name *">
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                placeholder="Your full name"
                className={INPUT_CLASS}
              />
            </FormField>
            <FormField label="Mobile Phone *">
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                placeholder="+91 98XXXXXXXX"
                className={INPUT_CLASS}
              />
            </FormField>

            <FormField label="Email Address *">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                readOnly={googleOnboarding}
                autoComplete="email"
                placeholder="you@yourbusiness.com"
                className={`${INPUT_CLASS} ${googleOnboarding ? "bg-[#f5f5f7] text-[#6e6e73]" : ""}`}
              />
            </FormField>
            {!googleOnboarding && (
              <FormField label="Password (min 6 chars) *">
                <input
                  type="password"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="new-password"
                  className={INPUT_CLASS}
                />
              </FormField>
            )}

            <FormField
              label={
                role === "WHOLESALER"
                  ? "Wholesale Firm Name *"
                  : "Shop / Kirana Store Name *"
              }
              className="sm:col-span-2"
            >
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
            <FormField label="Trade / FSSAI License (Optional)">
              <input
                value={licenseNumber}
                onChange={(e) => setLicenseNumber(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>

            <FormField
              label="Business Address / Market Yard *"
              className="sm:col-span-2"
            >
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
                className={INPUT_CLASS}
              />
            </FormField>

            <FormField label="City *">
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                required
                className={INPUT_CLASS}
              />
            </FormField>

            <div className="grid grid-cols-2 gap-3">
              <FormField label="State *">
                <input
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  required
                  className={INPUT_CLASS}
                />
              </FormField>
              <FormField label="Pincode *">
                <input
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  required
                  className={INPUT_CLASS}
                />
              </FormField>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0071e3] px-4 py-3 text-sm font-bold text-white hover:bg-[#005bb5] disabled:opacity-60 shadow-sm hover:-translate-y-0.5 transition-all"
          >
            {submitting ? "Creating Business Account..." : "Complete Registration"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <p className="text-center text-xs text-slate-600 pt-2 border-t border-slate-100">
          Already registered?{" "}
          <Link href="/login" className="font-bold text-[#0071e3] hover:underline">
            Sign In Instead
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#f5f5f7]">
      <PublicHeader />
      <Suspense fallback={<LoadingState label="Loading registration..." />}>
        <RegisterFormInner />
      </Suspense>
      <PublicFooter />
    </div>
  );
}
