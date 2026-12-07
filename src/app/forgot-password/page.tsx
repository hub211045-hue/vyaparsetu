"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, CheckCircle2 } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { useToast } from "@/components/ToastProvider";
import { FormField, INPUT_CLASS } from "@/components/ui";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { pushToast } = useToast();

  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [step, setStep] = useState<"request" | "reset">("request");
  const [loading, setLoading] = useState(false);

  async function requestReset(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const json = await apiRequest<{ message?: string }>(
        "/api/auth/forgot-password",
        {
          method: "POST",
          body: { email },
        }
      );
      pushToast(json.message || "Reset instructions generated", "success");
      setStep("reset");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed", "error");
    } finally {
      setLoading(false);
    }
  }

  async function submitReset(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await apiRequest("/api/auth/reset-password", {
        method: "POST",
        body: { token, password },
      });
      pushToast("Password updated! Sign in with your new password.", "success");
      router.push("/login");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Reset failed", "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#f5f5f7]">
      <PublicHeader />

      <main className="mx-auto max-w-md px-4 py-14 flex-1 w-full">
        <div className="rounded-3xl border border-black/[0.08] bg-white p-6 sm:p-8 shadow-[0_24px_60px_rgba(20,24,31,0.08)] space-y-5">
          <div className="flex items-center gap-2 text-[#0071e3]">
            <KeyRound className="h-5 w-5" />
            <h1 className="text-xl font-extrabold text-slate-900">
              Reset Account Password
            </h1>
          </div>

          {step === "request" ? (
            <form onSubmit={requestReset} className="space-y-4">
              <p className="text-xs text-slate-600">
                Enter your registered business email to generate a secure password
                reset token.
              </p>
              <FormField label="Registered Email">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className={INPUT_CLASS}
                />
              </FormField>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#0071e3] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#005bb5] disabled:opacity-60 transition-colors"
              >
                {loading ? "Generating Token..." : "Request Reset Token"}
              </button>
              <button
                type="button"
                onClick={() => setStep("reset")}
                className="w-full text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                Already have a token? Enter it manually
              </button>
            </form>
          ) : (
            <form onSubmit={submitReset} className="space-y-4">
              <div className="rounded-xl bg-teal-50 border border-teal-200 p-3 text-xs text-teal-900 flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
                <span>
                  Enter your reset token and choose a new password (min 6
                  characters).
                </span>
              </div>
              <FormField label="Reset Token">
                <input
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  required
                  className={`${INPUT_CLASS} font-mono text-xs`}
                />
              </FormField>
              <FormField label="New Password">
                <input
                  type="password"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className={INPUT_CLASS}
                />
              </FormField>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#0071e3] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#005bb5] disabled:opacity-60 transition-colors"
              >
                {loading ? "Updating Password..." : "Set New Password"}
              </button>
            </form>
          )}

          <p className="text-center text-xs text-slate-600 pt-2 border-t border-slate-100">
            <Link
              href="/login"
              className="font-semibold text-[#0071e3] hover:underline"
            >
              Back to Sign In
            </Link>
          </p>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
