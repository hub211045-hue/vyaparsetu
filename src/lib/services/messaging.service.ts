import nodemailer from "nodemailer";

export interface DeliveryCapabilities {
  totp: true;
  googleOAuth: boolean;
  emailOtp: boolean;
  smsOtp: boolean;
  emailProvider: string | null;
  smsProvider: string | null;
}

export interface SendResult {
  sent: boolean;
  configured: boolean;
  provider: string | null;
  error?: string;
}

function detectEmailProvider(): string | null {
  if (process.env.RESEND_API_KEY) return "Resend";
  if (process.env.BREVO_API_KEY) return "Brevo";
  if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) return "Gmail SMTP";
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) return "SMTP";
  return null;
}

function detectSmsProvider(): string | null {
  if (process.env.MSG91_AUTH_KEY && process.env.MSG91_TEMPLATE_ID) return "MSG91";
  if (
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_AUTH_TOKEN &&
    process.env.TWILIO_FROM_NUMBER
  ) {
    return "Twilio";
  }
  if (process.env.FAST2SMS_API_KEY) return "Fast2SMS";
  return null;
}

/**
 * Returns non-secret capability flags indicating which MFA/OTP channels are actively configured.
 */
export function getDeliveryCapabilities(): DeliveryCapabilities {
  const emailProvider = detectEmailProvider();
  const smsProvider = detectSmsProvider();
  return {
    totp: true,
    googleOAuth: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    emailOtp: Boolean(emailProvider),
    smsOtp: Boolean(smsProvider),
    emailProvider,
    smsProvider,
  };
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Normalizes a phone string into E.164 format (defaulting 10-digit Indian mobiles to +91).
 */
export function normalizePhoneNumber(rawPhone: string): string | null {
  const digits = rawPhone.replace(/[\s()-]/g, "");
  if (/^\+[1-9]\d{9,14}$/.test(digits)) {
    return digits;
  }
  const justDigits = digits.replace(/\D/g, "");
  if (/^[6-9]\d{9}$/.test(justDigits)) {
    return `+91${justDigits}`;
  }
  if (/^91[6-9]\d{9}$/.test(justDigits)) {
    return `+${justDigits}`;
  }
  return null;
}

function buildOtpHtmlEmail(params: {
  fullName: string;
  code: string;
  purposeLabel: string;
  expiresMinutes: number;
}): string {
  const safeName = escapeHtml(params.fullName || "Partner");
  const safePurpose = escapeHtml(params.purposeLabel);
  const safeCode = escapeHtml(params.code);

  return `
  <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f5f5f7;padding:24px;color:#1d1d1f;">
    <div style="max-width:460px;margin:0 auto;background:#ffffff;border-radius:16px;padding:28px;border:1px solid #e5e5ea;">
      <p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:0.06em;color:#0071e3;text-transform:uppercase;">VyaparSetu Security</p>
      <h2 style="margin:0 0 12px;font-size:20px;color:#1d1d1f;">${safePurpose}</h2>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#424245;">Hi ${safeName}, use this one-time verification code to proceed:</p>
      <div style="background:#f5f5f7;border-radius:12px;padding:16px;text-align:center;font-family:monospace;font-size:30px;font-weight:700;letter-spacing:6px;color:#1d1d1f;">
        ${safeCode}
      </div>
      <p style="margin:16px 0 0;font-size:12px;line-height:1.5;color:#6e6e73;">This code expires in ${params.expiresMinutes} minutes and can only be used once. Do not share it with anyone.</p>
    </div>
  </div>`;
}

/**
 * Sends a transactional security email (OTP or password reset) via the first configured email provider.
 */
export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<SendResult> {
  const provider = detectEmailProvider();
  if (!provider) {
    return {
      sent: false,
      configured: false,
      provider: null,
      error:
        "Email delivery is not configured yet. Add RESEND_API_KEY, BREVO_API_KEY, or GMAIL_USER + GMAIL_APP_PASSWORD in Vercel environment variables.",
    };
  }

  const fromEmail =
    process.env.EMAIL_FROM ||
    (process.env.GMAIL_USER
      ? `VyaparSetu Security <${process.env.GMAIL_USER}>`
      : "VyaparSetu Security <onboarding@resend.dev>");

  try {
    if (provider === "Resend") {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [params.to],
          subject: params.subject,
          html: params.html,
          text: params.text,
        }),
      });
      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        console.error("Resend email error:", res.status, errBody);
        return { sent: false, configured: true, provider, error: "Failed to deliver email via Resend" };
      }
      return { sent: true, configured: true, provider };
    }

    if (provider === "Brevo") {
      const senderMatch = fromEmail.match(/^(.*)<([^>]+)>$/);
      const senderName = senderMatch ? senderMatch[1].trim() : "VyaparSetu Security";
      const senderAddr = senderMatch ? senderMatch[2].trim() : fromEmail;
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": process.env.BREVO_API_KEY!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sender: { name: senderName, email: senderAddr },
          to: [{ email: params.to }],
          subject: params.subject,
          htmlContent: params.html,
          textContent: params.text,
        }),
      });
      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        console.error("Brevo email error:", res.status, errBody);
        return { sent: false, configured: true, provider, error: "Failed to deliver email via Brevo" };
      }
      return { sent: true, configured: true, provider };
    }

    const transporter =
      provider === "Gmail SMTP"
        ? nodemailer.createTransport({
            host: "smtp.gmail.com",
            port: 465,
            secure: true,
            auth: {
              user: process.env.GMAIL_USER,
              pass: process.env.GMAIL_APP_PASSWORD,
            },
          })
        : nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT || "587"),
            secure: process.env.SMTP_SECURE === "true",
            auth: {
              user: process.env.SMTP_USER,
              pass: process.env.SMTP_PASS,
            },
          });

    await transporter.sendMail({
      from: fromEmail,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
    });
    return { sent: true, configured: true, provider };
  } catch (error) {
    console.error("Email delivery exception:", error);
    return {
      sent: false,
      configured: true,
      provider,
      error: "Email delivery service temporarily unavailable",
    };
  }
}

export async function sendEmailOtp(params: {
  to: string;
  fullName: string;
  code: string;
  purposeLabel: string;
  expiresMinutes: number;
}): Promise<SendResult> {
  return sendTransactionalEmail({
    to: params.to,
    subject: `${params.code} is your VyaparSetu ${params.purposeLabel} code`,
    text: `Your VyaparSetu ${params.purposeLabel} verification code is ${params.code}. It expires in ${params.expiresMinutes} minutes.`,
    html: buildOtpHtmlEmail(params),
  });
}

/**
 * Dispatches an SMS OTP through the first configured SMS gateway (MSG91, Twilio, or Fast2SMS).
 */
export async function sendSmsOtp(params: {
  toPhone: string;
  code: string;
  purposeLabel: string;
  expiresMinutes: number;
}): Promise<SendResult> {
  const provider = detectSmsProvider();
  if (!provider) {
    return {
      sent: false,
      configured: false,
      provider: null,
      error:
        "Mobile SMS OTP gateway is not configured yet. Set MSG91, Twilio, or Fast2SMS credentials in Vercel environment variables.",
    };
  }

  const normalized = normalizePhoneNumber(params.toPhone);
  if (!normalized) {
    return {
      sent: false,
      configured: true,
      provider,
      error: "Valid mobile phone number is required",
    };
  }

  try {
    if (provider === "MSG91") {
      const mobileDigits = normalized.replace(/^\+/, "");
      const url = new URL("https://control.msg91.com/api/v5/otp");
      url.searchParams.set("template_id", process.env.MSG91_TEMPLATE_ID!);
      url.searchParams.set("mobile", mobileDigits);
      url.searchParams.set("otp", params.code);
      if (process.env.MSG91_SENDER_ID) {
        url.searchParams.set("sender", process.env.MSG91_SENDER_ID);
      }

      const res = await fetch(url.toString(), {
        method: "POST",
        headers: {
          authkey: process.env.MSG91_AUTH_KEY!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ OTP: params.code }),
      });
      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        console.error("MSG91 SMS error:", res.status, errBody);
        return { sent: false, configured: true, provider, error: "Failed to send SMS via MSG91" };
      }
      return { sent: true, configured: true, provider };
    }

    if (provider === "Twilio") {
      const sid = process.env.TWILIO_ACCOUNT_SID!;
      const token = process.env.TWILIO_AUTH_TOKEN!;
      const authHeader = Buffer.from(`${sid}:${token}`).toString("base64");
      const form = new URLSearchParams({
        To: normalized,
        From: process.env.TWILIO_FROM_NUMBER!,
        Body: `VyaparSetu ${params.purposeLabel} OTP: ${params.code}. Valid for ${params.expiresMinutes} min. Do not share.`,
      });
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${authHeader}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: form.toString(),
        }
      );
      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        console.error("Twilio SMS error:", res.status, errBody);
        return { sent: false, configured: true, provider, error: "Failed to send SMS via Twilio" };
      }
      return { sent: true, configured: true, provider };
    }

    const indianTenDigits = normalized.replace(/^\+91/, "");
    const res = await fetch("https://www.fast2sms.com/dev/bulkV2", {
      method: "POST",
      headers: {
        authorization: process.env.FAST2SMS_API_KEY!,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        route: "otp",
        variables_values: params.code,
        numbers: indianTenDigits,
      }),
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      console.error("Fast2SMS error:", res.status, errBody);
      return { sent: false, configured: true, provider, error: "Failed to send SMS via Fast2SMS" };
    }
    return { sent: true, configured: true, provider };
  } catch (error) {
    console.error("SMS delivery exception:", error);
    return {
      sent: false,
      configured: true,
      provider,
      error: "SMS gateway temporarily unavailable",
    };
  }
}
