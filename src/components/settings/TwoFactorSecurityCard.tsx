"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Mail,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { formatDateTime } from "@/lib/utils";
import { useToast } from "../ToastProvider";
import { Card, INPUT_CLASS, StatusBadge } from "../ui";

interface CapabilitiesResponse {
  capabilities: {
    totp: boolean;
    emailOtp: boolean;
    smsOtp: boolean;
    emailProvider: string | null;
    smsProvider: string | null;
  };
  account?: {
    totpEnabled: boolean;
    totpEnabledAt: string | null;
    remainingBackupCodes: number;
    emailVerifiedAt: string | null;
    phoneVerifiedAt: string | null;
    maskedEmail: string;
    maskedPhone: string;
  };
}

interface TotpSetupPayload {
  qrDataUrl: string;
  manualSecret: string;
  otpauthUri: string;
}

export function TwoFactorSecurityCard() {
  const { pushToast } = useToast();
  const [info, setInfo] = useState<CapabilitiesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  const [setupData, setSetupData] = useState<TotpSetupPayload | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [totpBusy, setTotpBusy] = useState(false);

  const [showDisable, setShowDisable] = useState(false);
  const [disableSecret, setDisableSecret] = useState("");
  const [disableMode, setDisableMode] = useState<"password" | "code">("password");

  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtpCode, setEmailOtpCode] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);

  const [smsPhone, setSmsPhone] = useState("");
  const [smsOtpSent, setSmsOtpSent] = useState(false);
  const [smsOtpCode, setSmsOtpCode] = useState("");
  const [smsBusy, setSmsBusy] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest<CapabilitiesResponse>("/api/auth/mfa/capabilities")
      .then((res) => {
        if (active) setInfo(res);
      })
      .catch(() => {
        // Keep quiet on initial passive load
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  async function startTotpSetup() {
    setTotpBusy(true);
    setBackupCodes(null);
    try {
      const res = await apiRequest<TotpSetupPayload>("/api/auth/mfa/totp/setup", {
        method: "POST",
      });
      setSetupData(res);
      setTotpCode("");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Could not start setup", "error");
    } finally {
      setTotpBusy(false);
    }
  }

  async function verifyTotpSetup(e: React.FormEvent) {
    e.preventDefault();
    setTotpBusy(true);
    try {
      const res = await apiRequest<{ backupCodes: string[] }>(
        "/api/auth/mfa/totp/verify",
        {
          method: "POST",
          body: { code: totpCode },
        }
      );
      setSetupData(null);
      setTotpCode("");
      setBackupCodes(res.backupCodes);
      pushToast("Google Authenticator 2FA enabled cleanly!", "success");
      setReloadTick((t) => t + 1);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Verification failed", "error");
    } finally {
      setTotpBusy(false);
    }
  }

  async function disableTotp(e: React.FormEvent) {
    e.preventDefault();
    setTotpBusy(true);
    try {
      await apiRequest("/api/auth/mfa/totp", {
        method: "DELETE",
        body:
          disableMode === "password"
            ? { password: disableSecret }
            : { code: disableSecret },
      });
      setShowDisable(false);
      setDisableSecret("");
      setBackupCodes(null);
      pushToast("Google Authenticator 2FA disabled", "success");
      setReloadTick((t) => t + 1);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Could not disable 2FA", "error");
    } finally {
      setTotpBusy(false);
    }
  }

  async function sendChannelOtp(channel: "EMAIL" | "SMS") {
    const setBusy = channel === "EMAIL" ? setEmailBusy : setSmsBusy;
    setBusy(true);
    try {
      const res = await apiRequest<{ message?: string }>("/api/auth/otp/send", {
        method: "POST",
        body:
          channel === "EMAIL"
            ? { channel: "EMAIL", purpose: "EMAIL_VERIFY" }
            : {
                channel: "SMS",
                purpose: "PHONE_VERIFY",
                ...(smsPhone.trim() ? { phone: smsPhone.trim() } : {}),
              },
      });
      if (channel === "EMAIL") setEmailOtpSent(true);
      else setSmsOtpSent(true);
      pushToast(res.message || "OTP sent successfully", "success");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to send OTP", "error");
    } finally {
      setBusy(false);
    }
  }

  async function verifyChannelOtp(channel: "EMAIL" | "SMS", e: React.FormEvent) {
    e.preventDefault();
    const setBusy = channel === "EMAIL" ? setEmailBusy : setSmsBusy;
    const code = channel === "EMAIL" ? emailOtpCode : smsOtpCode;
    setBusy(true);
    try {
      await apiRequest("/api/auth/otp/verify", {
        method: "POST",
        body: {
          channel,
          purpose: channel === "EMAIL" ? "EMAIL_VERIFY" : "PHONE_VERIFY",
          code,
        },
      });
      if (channel === "EMAIL") {
        setEmailOtpSent(false);
        setEmailOtpCode("");
      } else {
        setSmsOtpSent(false);
        setSmsOtpCode("");
      }
      pushToast(
        channel === "EMAIL"
          ? "Email verified successfully!"
          : "Mobile number verified successfully!",
        "success"
      );
      setReloadTick((t) => t + 1);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Invalid OTP", "error");
    } finally {
      setBusy(false);
    }
  }

  function copyText(text: string, label: string) {
    navigator.clipboard?.writeText(text);
    pushToast(`${label} copied`, "success");
  }

  const acct = info?.account;
  const caps = info?.capabilities;

  return (
    <Card className="p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.08] pb-4">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-[#1d1d1f]">
            <KeyRound className="h-4 w-4 text-[#0071e3]" />
            Two-Factor Authentication &amp; OTP Verification
          </h2>
          <p className="text-xs text-[#6e6e73] mt-0.5">
            Protect your VyaparSetu portal with Google Authenticator (TOTP), verified Gmail/Email OTP, and Mobile SMS OTP.
          </p>
        </div>
        {acct && (
          <StatusBadge status={acct.totpEnabled ? "ACTIVE" : "PENDING"} />
        )}
      </div>

      {loading ? (
        <p className="text-xs text-[#6e6e73]">Checking authentication security configuration...</p>
      ) : (
        <div className="space-y-5">
          {/* Google Authenticator (TOTP) */}
          <div className="rounded-2xl border border-black/[0.08] bg-[#f5f5f7]/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <QrCode className="h-5 w-5 text-[#0071e3] mt-0.5 shrink-0" />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#1d1d1f]">
                      Google Authenticator (TOTP)
                    </span>
                    <span className="rounded-full bg-[#0071e3]/12 px-2 py-0.5 text-[10px] font-semibold text-[#0071e3]">
                      Ready · Zero API Key
                    </span>
                  </div>
                  <p className="text-xs text-[#6e6e73] mt-0.5">
                    {acct?.totpEnabled
                      ? `Active since ${formatDateTime(acct.totpEnabledAt)} · ${acct.remainingBackupCodes} backup recovery codes remaining`
                      : "Scan a QR code with Google Authenticator or Authy for 6-digit login codes."}
                  </p>
                </div>
              </div>

              {acct && !acct.totpEnabled && !setupData && (
                <button
                  type="button"
                  onClick={startTotpSetup}
                  disabled={totpBusy}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0071e3] px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#005bb5] disabled:opacity-60"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {totpBusy ? "Generating..." : "Set Up Authenticator"}
                </button>
              )}

              {acct?.totpEnabled && (
                <button
                  type="button"
                  onClick={() => setShowDisable((v) => !v)}
                  className="rounded-full border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100"
                >
                  {showDisable ? "Cancel" : "Disable 2FA"}
                </button>
              )}
            </div>

            {setupData && (
              <div className="rounded-2xl border border-black/[0.08] bg-white p-4 grid grid-cols-1 md:grid-cols-[200px_1fr] gap-4 items-center">
                <div className="flex flex-col items-center gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={setupData.qrDataUrl}
                    alt="Google Authenticator QR code"
                    className="h-44 w-44 rounded-xl border border-black/[0.08] bg-white p-2"
                  />
                  <span className="text-[11px] text-[#6e6e73] text-center">
                    Scan in Google Authenticator
                  </span>
                </div>

                <div className="space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-[#1d1d1f]">
                      1. Scan QR code or enter setup key manually:
                    </p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <code className="flex-1 rounded-xl border border-black/[0.08] bg-[#f5f5f7] px-3 py-2 text-xs font-mono text-[#1d1d1f] break-all">
                        {setupData.manualSecret}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyText(setupData.manualSecret, "Setup key")}
                        className="inline-flex items-center gap-1 rounded-full border border-black/[0.1] bg-white px-3 py-1.5 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </button>
                    </div>
                  </div>

                  <form onSubmit={verifyTotpSetup} className="space-y-2">
                    <p className="text-xs font-semibold text-[#1d1d1f]">
                      2. Enter the 6-digit code shown in your app:
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value)}
                        inputMode="numeric"
                        maxLength={8}
                        required
                        placeholder="123456"
                        className={`${INPUT_CLASS} w-full sm:max-w-[180px] font-mono tracking-widest text-center`}
                      />
                      <button
                        type="submit"
                        disabled={totpBusy}
                        className="rounded-full bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005bb5] disabled:opacity-60"
                      >
                        {totpBusy ? "Verifying..." : "Verify & Enable"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSetupData(null)}
                        className="rounded-full border border-black/[0.1] bg-white px-3.5 py-2 text-xs font-medium text-[#6e6e73] hover:text-[#1d1d1f]"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {backupCodes && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    Save These 8 Single-Use Backup Recovery Codes Now
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(backupCodes.join("\n"), "Backup codes")}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-white px-3 py-1 text-[11px] font-medium text-amber-900"
                  >
                    <Copy className="h-3 w-3" />
                    Copy All
                  </button>
                </div>
                <p className="text-[11px] text-amber-800">
                  Shown only once. If you lose your phone, any of these codes lets you sign in.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  {backupCodes.map((c) => (
                    <code
                      key={c}
                      className="rounded-lg bg-white border border-amber-200 px-2.5 py-1.5 text-center font-mono text-xs font-semibold text-[#1d1d1f]"
                    >
                      {c}
                    </code>
                  ))}
                </div>
              </div>
            )}

            {showDisable && acct?.totpEnabled && (
              <form
                onSubmit={disableTotp}
                className="rounded-2xl border border-rose-200 bg-white p-4 space-y-3"
              >
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setDisableMode("password");
                      setDisableSecret("");
                    }}
                    className={`rounded-full px-3 py-1 font-medium ${
                      disableMode === "password"
                        ? "bg-[#1d1d1f] text-white"
                        : "bg-[#f5f5f7] text-[#6e6e73]"
                    }`}
                  >
                    Verify via Password
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDisableMode("code");
                      setDisableSecret("");
                    }}
                    className={`rounded-full px-3 py-1 font-medium ${
                      disableMode === "code"
                        ? "bg-[#1d1d1f] text-white"
                        : "bg-[#f5f5f7] text-[#6e6e73]"
                    }`}
                  >
                    Verify via 6-Digit Code
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type={disableMode === "password" ? "password" : "text"}
                    value={disableSecret}
                    onChange={(e) => setDisableSecret(e.target.value)}
                    required
                    placeholder={
                      disableMode === "password"
                        ? "Enter current account password"
                        : "Enter 6-digit Authenticator code"
                    }
                    className={`${INPUT_CLASS} max-w-xs`}
                  />
                  <button
                    type="submit"
                    disabled={totpBusy}
                    className="rounded-full bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                  >
                    {totpBusy ? "Disabling..." : "Confirm Disable"}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Gmail/Email OTP & Mobile SMS OTP Verification */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Email OTP Box */}
            <div className="rounded-2xl border border-black/[0.08] bg-[#f5f5f7]/60 p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <Mail className="h-4 w-4 text-[#0071e3] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs font-semibold text-[#1d1d1f]">
                      Email / Gmail Verification ({acct?.maskedEmail})
                    </p>
                    <p className="text-[11px] text-[#6e6e73] mt-0.5">
                      {caps?.emailOtp
                        ? `Gateway active (${caps.emailProvider})`
                        : "Needs Email API key (Resend / Brevo / Gmail App Password)"}
                    </p>
                  </div>
                </div>
                {acct?.emailVerifiedAt ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-900">
                    <CheckCircle2 className="h-3 w-3" />
                    Verified
                  </span>
                ) : (
                  <StatusBadge status="PENDING" />
                )}
              </div>

              {!acct?.emailVerifiedAt && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => sendChannelOtp("EMAIL")}
                    disabled={emailBusy || !caps?.emailOtp}
                    className="rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1d1d1f] transition-colors hover:bg-black/[0.04] disabled:opacity-50"
                  >
                    {emailBusy
                      ? "Sending..."
                      : caps?.emailOtp
                        ? "Send Email OTP"
                        : "Email Key Not Set Yet"}
                  </button>

                  {emailOtpSent && (
                    <form onSubmit={(e) => verifyChannelOtp("EMAIL", e)} className="flex flex-wrap gap-2">
                      <input
                        value={emailOtpCode}
                        onChange={(e) => setEmailOtpCode(e.target.value)}
                        inputMode="numeric"
                        maxLength={6}
                        required
                        placeholder="6-digit OTP"
                        className={`${INPUT_CLASS} w-full sm:max-w-[140px] font-mono text-xs`}
                      />
                      <button
                        type="submit"
                        disabled={emailBusy}
                        className="rounded-full bg-[#0071e3] px-3.5 py-1.5 text-xs font-medium text-white"
                      >
                        Verify
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>

            {/* Mobile SMS OTP Box */}
            <div className="rounded-2xl border border-black/[0.08] bg-[#f5f5f7]/60 p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <Smartphone className="h-4 w-4 text-[#0071e3] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs font-semibold text-[#1d1d1f]">
                      Mobile SMS OTP ({acct?.maskedPhone})
                    </p>
                    <p className="text-[11px] text-[#6e6e73] mt-0.5">
                      {caps?.smsOtp
                        ? `Gateway active (${caps.smsProvider})`
                        : "Needs SMS API key (MSG91 / Twilio / Fast2SMS)"}
                    </p>
                  </div>
                </div>
                {acct?.phoneVerifiedAt ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-900">
                    <CheckCircle2 className="h-3 w-3" />
                    Verified
                  </span>
                ) : (
                  <StatusBadge status="PENDING" />
                )}
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <input
                    value={smsPhone}
                    onChange={(e) => setSmsPhone(e.target.value)}
                    placeholder="Optional new 10-digit mobile"
                    className={`${INPUT_CLASS} w-full sm:max-w-[190px] py-1.5 text-xs`}
                  />
                  <button
                    type="button"
                    onClick={() => sendChannelOtp("SMS")}
                    disabled={smsBusy || !caps?.smsOtp}
                    className="rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1d1d1f] transition-colors hover:bg-black/[0.04] disabled:opacity-50"
                  >
                    {smsBusy
                      ? "Sending..."
                      : caps?.smsOtp
                        ? "Send SMS OTP"
                        : "SMS Key Not Set Yet"}
                  </button>
                </div>

                {smsOtpSent && (
                  <form onSubmit={(e) => verifyChannelOtp("SMS", e)} className="flex flex-wrap gap-2">
                    <input
                      value={smsOtpCode}
                      onChange={(e) => setSmsOtpCode(e.target.value)}
                      inputMode="numeric"
                      maxLength={6}
                      required
                      placeholder="6-digit OTP"
                      className={`${INPUT_CLASS} w-full sm:max-w-[140px] font-mono text-xs`}
                    />
                    <button
                      type="submit"
                      disabled={smsBusy}
                      className="rounded-full bg-[#0071e3] px-3.5 py-1.5 text-xs font-medium text-white"
                    >
                      Verify
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
