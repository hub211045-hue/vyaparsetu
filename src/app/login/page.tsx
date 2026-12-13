"use client";

import React, { Suspense, useState } from "react";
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
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { useToast } from "@/components/ToastProvider";
import { FormField, INPUT_CLASS, LoadingState } from "@/components/ui";

interface LoginResponse {
  user: { fullName: string };
  redirectTo: string;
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const data = await apiRequest<LoginResponse>("/api/auth/login", {
        method: "POST",
        body: { email, password },
      });
      pushToast(`Welcome back, ${data.user.fullName}!`, "success");
      const nextUrl = searchParams.get("next");
      const safeNext =
        nextUrl &&
        nextUrl.startsWith("/") &&
        !nextUrl.startsWith("//") &&
        !nextUrl.startsWith("/\\")
          ? nextUrl
          : data.redirectTo;
      router.push(safeNext);
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Sign in failed";
      setError(msg);
      pushToast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 sm:px-6 py-12 flex-1 w-full">
      <div className="rounded-3xl border border-black/[0.08] bg-white p-6 sm:p-8 shadow-[0_24px_60px_rgba(20,24,31,0.08)] space-y-6">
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

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
            {error}
          </div>
        )}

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
    <div className="min-h-screen flex flex-col bg-[#f5f5f7]">
      <PublicHeader />
      <Suspense fallback={<LoadingState label="Preparing sign-in form..." />}>
        <LoginFormInner />
      </Suspense>
      <PublicFooter />
    </div>
  );
}
