"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, CheckCircle2, Mail, Smartphone } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { useToast } from "@/components/ToastProvider";
import { FormField, INPUT_CLASS } from "@/components/ui";

interface CapsPayload {
  capabilities: {
    emailOtp: boolean;
    smsOtp: boolean;
  };
}

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { pushToast } = useToast();

  const [mode, setMode] = useState<"EMAIL_OTP" | "SMS_OTP" | "TOKEN">("EMAIL_OTP");
  const [caps, setCaps] = useState({ emailOtp: false, smsOtp: false });

  const [identifier, setIdentifier] = useState("");
  const [tokenOrCode, setTokenOrCode] = useState("");
  const [password, setPassword] = useState("");
  const [step, setStep] = useState<"request" | "reset">("request");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiRequest<CapsPayload>("/api/auth/mfa/capabilities")
      .then((res) => setCaps(res.capabilities))
      .catch(() => {});
  }, []);

  async function requestReset(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "TOKEN") {
        const json = await apiRequest<{ message?: string }>("/api/auth/forgot-password", {
          method: "POST",
          body: { email: identifier },
        });
        pushToast(json.message || "Reset instructions generated", "success");
      } else {
        const channel = mode === "EMAIL_OTP" ? "EMAIL" : "SMS";
        const json = await apiRequest<{ message?: string }>("/api/auth/otp/send", {
          method: "POST",
          body: { channel, purpose: "PASSWORD_RESET", identifier },
        });
        pushToast(json.message || "6-digit OTP sent", "success");
      }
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
        body:
          mode === "TOKEN"
            ? { token: tokenOrCode, password }
            : {
                channel: mode === "EMAIL_OTP" ? "EMAIL" : "SMS",
                identifier,
                code: tokenOrCode,
                password,
              },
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
    <div className="min-h-screen w-full min-w-0 flex flex-col bg-[#f5f5f7]">
      <PublicHeader />

      <main className="mx-auto max-w-md px-4 py-14 flex-1 w-full min-w-0">
        <div className="rounded-3xl border border-black/[0.08] bg-white p-6 sm:p-8 shadow-[0_24px_60px_rgba(20,24,31,0.08)] space-y-5">
          <div className="flex items-center gap-2 text-[#0071e3]">
            <KeyRound className="h-5 w-5" />
            <h1 className="text-xl font-extrabold text-[#1d1d1f]">
              Reset Account Password
            </h1>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                setMode("EMAIL_OTP");
                setStep("request");
              }}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium ${
                mode === "EMAIL_OTP"
                  ? "bg-[#1d1d1f] text-white"
                  : "bg-[#f5f5f7] text-[#6e6e73]"
              }`}
            >
              <Mail className="h-3.5 w-3.5" />
              Email OTP
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("SMS_OTP");
                setStep("request");
              }}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium ${
                mode === "SMS_OTP"
                  ? "bg-[#1d1d1f] text-white"
                  : "bg-[#f5f5f7] text-[#6e6e73]"
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              Mobile OTP
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("TOKEN");
                setStep("request");
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                mode === "TOKEN"
                  ? "bg-[#1d1d1f] text-white"
                  : "bg-[#f5f5f7] text-[#6e6e73]"
              }`}
            >
              Reset Token
            </button>
          </div>

          {step === "request" ? (
            <form onSubmit={requestReset} className="space-y-4">
              <p className="text-xs text-[#6e6e73]">
                {mode === "SMS_OTP"
                  ? caps.smsOtp
                    ? "Enter your verified mobile number to receive a 6-digit SMS OTP."
                    : "SMS gateway key is not configured on the server yet; configure MSG91/Twilio/Fast2SMS to enable mobile OTP."
                  : mode === "EMAIL_OTP"
                    ? caps.emailOtp
                      ? "Enter your registered email to receive a 6-digit verification OTP."
                      : "Email delivery key is not configured on the server yet; configure Gmail SMTP/Resend/Brevo to send email OTP."
                    : "Enter your registered business email to generate a recovery token."}
              </p>
              <FormField
                label={mode === "SMS_OTP" ? "Verified Mobile Number" : "Registered Email"}
              >
                <input
                  type={mode === "SMS_OTP" ? "tel" : "email"}
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  required
                  placeholder={
                    mode === "SMS_OTP" ? "+91 98XXXXXXXX" : "you@yourbusiness.com"
                  }
                  className={INPUT_CLASS}
                />
              </FormField>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#0071e3] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#005bb5] disabled:opacity-60 transition-colors"
              >
                {loading
                  ? "Sending..."
                  : mode === "TOKEN"
                    ? "Request Reset Token"
                    : "Send 6-Digit OTP"}
              </button>
              <button
                type="button"
                onClick={() => setStep("reset")}
                className="w-full text-xs font-semibold text-[#6e6e73] hover:text-[#1d1d1f]"
              >
                Already have a code / token? Enter it
              </button>
            </form>
          ) : (
            <form onSubmit={submitReset} className="space-y-4">
              <div className="rounded-xl bg-[#0071e3]/[0.08] border border-[#0071e3]/20 p-3 text-xs text-[#1d1d1f] flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#0071e3] shrink-0 mt-0.5" />
                <span>
                  {mode === "TOKEN"
                    ? "Enter your reset token and choose a new password (min 6 characters)."
                    : "Enter the 6-digit OTP sent to your inbox/phone and set a new password."}
                </span>
              </div>
              {mode !== "TOKEN" && (
                <FormField
                  label={mode === "SMS_OTP" ? "Verified Mobile Number" : "Registered Email"}
                >
                  <input
                    type={mode === "SMS_OTP" ? "tel" : "email"}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    required
                    className={INPUT_CLASS}
                  />
                </FormField>
              )}
              <FormField label={mode === "TOKEN" ? "Reset Token" : "6-Digit OTP"}>
                <input
                  value={tokenOrCode}
                  onChange={(e) => setTokenOrCode(e.target.value)}
                  required
                  inputMode={mode === "TOKEN" ? "text" : "numeric"}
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

          <p className="text-center text-xs text-[#6e6e73] pt-2 border-t border-black/[0.06]">
            <Link href="/login" className="font-semibold text-[#0071e3] hover:underline">
              Back to Sign In
            </Link>
          </p>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
