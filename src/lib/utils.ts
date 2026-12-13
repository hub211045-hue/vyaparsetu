import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(amount: number | string | { toString(): string } | null | undefined): string {
  const num = Number(amount ?? 0);
  if (Number.isNaN(num)) return "₹0.00";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function formatDateTime(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function generateCode(prefix: string): string {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const randomBytes = new Uint8Array(4);
  crypto.getRandomValues(randomBytes);
  const rand = Array.from(randomBytes, (b) => alphabet[b % alphabet.length]).join("");
  return `${prefix}-${y}${m}${d}-${rand}`;
}

export function serializeDecimals<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value !== "object") return value;
  if (value instanceof Date) return value.toISOString() as unknown as T;
  if (Array.isArray(value)) {
    return value.map((item) => serializeDecimals(item)) as unknown as T;
  }
  if (
    typeof (value as { toNumber?: unknown }).toNumber === "function" ||
    value.constructor?.name === "Decimal"
  ) {
    return Number(String(value)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = serializeDecimals(v);
  }
  return out as T;
}

function isSafeImageSrc(candidate: string): boolean {
  if (candidate.startsWith("/") && !candidate.startsWith("//") && !candidate.startsWith("/\\")) {
    return true;
  }
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Unwraps Google Images redirect links (`google.com/imgres?imgurl=...`) into clean
 * direct image URLs and rejects unsafe schemes (`javascript:`, `data:`, protocol-relative).
 */
export function normalizeImageUrl(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    if (trimmed.includes("google.com/imgres")) {
      const parsed = new URL(trimmed);
      const inner = parsed.searchParams.get("imgurl")?.trim();
      if (inner && isSafeImageSrc(inner)) return inner;
      return null;
    }
  } catch {
    // Fall through to safe-scheme validation
  }
  return isSafeImageSrc(trimmed) ? trimmed : null;
}
