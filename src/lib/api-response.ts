import { NextRequest, NextResponse } from "next/server";
import type { ZodType } from "zod";
import { serializeDecimals } from "./utils";
import { parseBody } from "./validators";

export interface RequestClientMeta {
  ipAddress: string | null;
  userAgent: string | null;
  deviceLabel: string;
}

export function apiOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(serializeDecimals(data), { status });
}

export function apiError(message: string, status = 400): NextResponse {
  return NextResponse.json({ error: message }, { status });
}

/**
 * Parses and validates a JSON request body against a Zod schema, returning a uniform 400 error response on invalid payloads.
 */
export async function parseJsonBody<T>(
  req: NextRequest,
  schema: ZodType<T>
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { ok: false, response: apiError("Invalid JSON request body", 400) };
  }

  const parsed = parseBody(schema, raw);
  if (!parsed.success) {
    return { ok: false, response: apiError(parsed.error, 400) };
  }

  return { ok: true, data: parsed.data };
}

/**
 * Extracts client IP address and human-readable browser/OS label from incoming request headers for session auditing.
 */
export function getRequestClientMeta(req: NextRequest): RequestClientMeta {
  const forwardedFor = req.headers.get("x-forwarded-for");
  const realIp = req.headers.get("x-real-ip");
  const ipAddress = forwardedFor
    ? forwardedFor.split(",")[0]?.trim() || null
    : realIp?.trim() || null;

  const userAgent = req.headers.get("user-agent")?.slice(0, 300) || null;
  const deviceLabel = formatDeviceLabel(userAgent);

  return { ipAddress, userAgent, deviceLabel };
}

function formatDeviceLabel(ua: string | null): string {
  if (!ua) return "Web Client";

  let browser = "Browser";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = "Chrome";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = "Safari";
  else if (/curl|node|undici/i.test(ua)) browser = "API Client";

  let os = "Web";
  if (/Android/i.test(ua)) os = "Android";
  else if (/iPhone|iPad|iOS/i.test(ua)) os = "iOS";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Macintosh|Mac OS/i.test(ua)) os = "macOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  return `${browser} on ${os}`;
}

export function handleApiError(
  context: string,
  error: unknown,
  fallbackMessage = "Unable to complete request"
): NextResponse {
  console.error(`${context}:`, error);
  if (process.env.NODE_ENV !== "production" && error instanceof Error && error.message) {
    return apiError(error.message, 500);
  }
  return apiError(fallbackMessage, 500);
}
