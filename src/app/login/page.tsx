"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  LogIn,
  ArrowRight,
  KeyRound,
  ShieldCheck,
  Eye,
  EyeOff,
} from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { useToast } from "@/components/ToastProvider";
import { FormField, INPUT_CLASS, LoadingState } from "@/components/ui";

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  google_not_configured:
    "Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET in Vercel Environment Variables.",
  cancelled: "Google sign-in was cancelled.",
  google_denied: "Google denied authorization for sign-in.",
  invalid_oauth_state: "Google sign-in session expired. Please try again.",
  google_mismatch: "This email is already linked to a different Google account.",
  account_inactive: "This account is currently inactive. Contact platform admin.",
  google_callback_failed: "Unable to complete Google sign-in. Please try again.",
};

interface LoginResponse {
  user?: { fullName: string };
  redirectTo?: string;
  requiresTwoFactor?: boolean;
  challengeToken?: string;
  availableMethods?: Array<"TOTP" | "BACKUP_CODE" | "EMAIL" | "SMS">;
  maskedEmail?: string;
  maskedPhone?: string;
}

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { pushToast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [availableMethods, setAvailableMethods] = useState<
    Array<"TOTP" | "BACKUP_CODE" | "EMAIL" | "SMS">
  >(["TOTP", "BACKUP_CODE"]);
  const [mfaMethod, setMfaMethod] = useState<"TOTP" | "BACKUP_CODE" | "EMAIL" | "SMS">("TOTP");
  const [mfaCode, setMfaCode] = useState("");
  const [maskedTarget, setMaskedTarget] = useState<{ email?: string; phone?: string }>({});
  const [sendingOtp, setSendingOtp] = useState(false);

  const oauthErrorParam = searchParams.get("oauth_error");
  const mfaPendingParam = searchParams.get("mfa");
  const oauthErrorMsg = oauthErrorParam
    ? OAUTH_ERROR_MESSAGES[oauthErrorParam] || "Google sign-in failed."
    : "";

  useEffect(() => {
    if (mfaPendingParam !== "1") return;
    let active = true;
    apiRequest<LoginResponse>("/api/auth/login/pending-2fa")
      .then((data) => {
        if (!active || !data.requiresTwoFactor || !data.challengeToken) return;
        const methods = data.availableMethods?.length
          ? data.availableMethods
          : (["TOTP", "BACKUP_CODE"] as const);
        setChallengeToken(data.challengeToken);
        setAvailableMethods([...methods]);
        setMfaMethod(methods[0]);
        setMaskedTarget({ email: data.maskedEmail, phone: data.maskedPhone });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [mfaPendingParam]);

  function completeRedirect(defaultRoute: string) {
    const nextUrl = searchParams.get("next");
    const safeNext =
      nextUrl &&
      nextUrl.startsWith("/") &&
      !nextUrl.startsWith("//") &&
      !nextUrl.startsWith("/\\")
        ? nextUrl
        : defaultRoute;
    router.push(safeNext);
    router.refresh();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const data = await apiRequest<LoginResponse>("/api/auth/login", {
        method: "POST",
        body: { email, password },
      });

      if (data.requiresTwoFactor && data.challengeToken) {
        const methods = data.availableMethods?.length
          ? data.availableMethods
          : (["TOTP", "BACKUP_CODE"] as const);
        setChallengeToken(data.challengeToken);
        setAvailableMethods([...methods]);
        setMfaMethod(methods[0]);
        setMfaCode("");
        setMaskedTarget({ email: data.maskedEmail, phone: data.maskedPhone });
        pushToast("Enter your 2-factor verification code to complete sign-in.", "info");
        return;
      }

      pushToast(`Welcome back, ${data.user?.fullName ?? "Partner"}!`, "success");
      completeRedirect(data.redirectTo || "/");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Sign in failed";
      setError(msg);
      pushToast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerify2fa(e: React.FormEvent) {
    e.preventDefault();
    if (!challengeToken) return;
    setError("");
    setSubmitting(true);
    try {
      const data = await apiRequest<LoginResponse>("/api/auth/login/verify-2fa", {
        method: "POST",
        body: {
          challengeToken,
          method: mfaMethod,
          code: mfaCode,
        },
      });
      pushToast(`Welcome back, ${data.user?.fullName ?? "Partner"}!`, "success");
      completeRedirect(data.redirectTo || "/");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "2FA verification failed";
      setError(msg);
      pushToast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSendLoginOtp(channel: "EMAIL" | "SMS") {
    if (!challengeToken) return;
    setSendingOtp(true);
    setError("");
    try {
      const res = await apiRequest<{ message?: string }>("/api/auth/otp/send", {
        method: "POST",
        body: { channel, purpose: "LOGIN_2FA", challengeToken },
      });
      pushToast(res.message || "OTP sent", "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to send OTP";
      setError(msg);
      pushToast(msg, "error");
    } finally {
      setSendingOtp(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg px-3 sm:px-6 py-6 sm:py-12 flex-1 w-full">
      <div className="mb-3 flex justify-center">
        <Link
          href="/#catalogue"
          className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-4 py-1.5 text-xs font-semibold text-[#1d1d1f] shadow-2xs hover:border-[#0071e3] hover:text-[#0071e3] transition-colors"
        >
          Want to explore first? Browse Products Without Login
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <div className="rounded-3xl border border-black/[0.08] bg-white p-5 sm:p-8 shadow-[0_24px_60px_rgba(20,24,31,0.08)] space-y-6">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0071e3]/[0.08] border border-[#0071e3]/20 px-3 py-1 text-xs font-bold text-[#0071e3]">
            <LogIn className="h-3.5 w-3.5" />
            Verified Business Access
          </span>
          <h1 className="mt-3 text-2xl font-extrabold text-slate-900">
            Sign In to VyaparSetu
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Enter your registered business email and password to open your portal.
          </p>
        </div>

        {(error || oauthErrorMsg) && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
            {error || oauthErrorMsg}
          </div>
        )}

        {!challengeToken ? (
          <div className="space-y-4">
            <GoogleAuthButton nextPath={searchParams.get("next")} />

            <div className="relative flex items-center py-0.5">
              <div className="flex-grow border-t border-black/[0.08]" />
              <span className="mx-3 shrink-0 text-[11px] font-medium uppercase tracking-wider text-[#86868b]">
                or sign in with email
              </span>
              <div className="flex-grow border-t border-black/[0.08]" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
            <FormField label="Business Email Address">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                placeholder="you@yourbusiness.com"
                className={INPUT_CLASS}
              />
            </FormField>

            <FormField
              label="Password"
              rightAction={
                <Link
                  href="/forgot-password"
                  className="text-xs font-semibold text-[#0071e3] hover:underline flex items-center gap-1"
                >
                  <KeyRound className="h-3 w-3" />
                  Forgot Password?
                </Link>
              }
            >
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className={`${INPUT_CLASS} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </FormField>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0071e3] px-4 py-3 text-sm font-bold text-white hover:bg-[#005bb5] disabled:opacity-60 shadow-sm hover:-translate-y-0.5 transition-all"
            >
              {submitting ? "Signing in..." : "Sign In"}
              <ArrowRight className="h-4 w-4" />
            </button>
            </form>
          </div>
        ) : (
          <form onSubmit={handleVerify2fa} className="space-y-4">
            <div className="rounded-xl border border-[#0071e3]/20 bg-[#0071e3]/[0.06] px-3.5 py-2.5 text-xs text-[#1d1d1f]">
              <p className="font-semibold">Two-Factor Verification Required</p>
              <p className="text-[11px] text-[#6e6e73] mt-0.5">
                Choose a verification method below to finish signing into your portal.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {availableMethods.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMfaMethod(m);
                    setMfaCode("");
                    setError("");
                  }}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                    mfaMethod === m
                      ? "bg-[#1d1d1f] text-white"
                      : "bg-[#f5f5f7] text-[#6e6e73] hover:text-[#1d1d1f]"
                  }`}
                >
                  {m === "TOTP"
                    ? "Google Authenticator"
                    : m === "BACKUP_CODE"
                      ? "Backup Code"
                      : m === "EMAIL"
                        ? "Email OTP"
                        : "SMS OTP"}
                </button>
              ))}
            </div>

            {(mfaMethod === "EMAIL" || mfaMethod === "SMS") && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-black/[0.08] bg-[#f5f5f7] px-3 py-2 text-xs">
                <span className="text-[#6e6e73]">
                  Send code to{" "}
                  <strong className="text-[#1d1d1f]">
                    {mfaMethod === "EMAIL" ? maskedTarget.email : maskedTarget.phone}
                  </strong>
                </span>
                <button
                  type="button"
                  disabled={sendingOtp}
                  onClick={() => handleSendLoginOtp(mfaMethod)}
                  className="rounded-full bg-white border border-black/[0.1] px-3 py-1 text-xs font-semibold text-[#0071e3] hover:bg-black/[0.03] disabled:opacity-50"
                >
                  {sendingOtp ? "Sending..." : "Send OTP"}
                </button>
              </div>
            )}

            <FormField
              label={
                mfaMethod === "BACKUP_CODE"
                  ? "Single-Use Backup Recovery Code"
                  : "6-Digit Verification Code"
              }
            >
              <input
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                required
                inputMode={mfaMethod === "BACKUP_CODE" ? "text" : "numeric"}
                maxLength={12}
                placeholder={mfaMethod === "BACKUP_CODE" ? "XXXX-XXXX" : "123456"}
                className={`${INPUT_CLASS} font-mono tracking-widest text-center`}
              />
            </FormField>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0071e3] px-4 py-3 text-sm font-bold text-white hover:bg-[#005bb5] disabled:opacity-60 shadow-sm transition-all"
            >
              {submitting ? "Verifying..." : "Verify & Sign In"}
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setChallengeToken(null);
                setMfaCode("");
                setError("");
              }}
              className="w-full text-center text-xs font-medium text-[#6e6e73] hover:text-[#1d1d1f]"
            >
              Back to Email &amp; Password
            </button>
          </form>
        )}

        <div className="rounded-xl border border-black/[0.08] bg-[#f5f5f7] px-3.5 py-2.5 flex items-start gap-2.5 text-[11px] text-[#1d1d1f]">
          <ShieldCheck className="h-4 w-4 text-[#0071e3] shrink-0 mt-0.5" />
          <span>
            Live sign-ins create encrypted database-tracked sessions with role-based
            tenant isolation across Wholesalers, Shopkeepers, and Admins.
          </span>
        </div>

        <p className="text-center text-xs text-slate-600 pt-2 border-t border-slate-100">
          New wholesaler or kirana store?{" "}
          <Link href="/register" className="font-bold text-[#0071e3] hover:underline">
            Register Your Business
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen w-full min-w-0 flex flex-col bg-[#f5f5f7]">
      <PublicHeader />
      <Suspense fallback={<LoadingState label="Preparing sign-in form..." />}>
        <LoginFormInner />
      </Suspense>
      <PublicFooter />
    </div>
  );
}
