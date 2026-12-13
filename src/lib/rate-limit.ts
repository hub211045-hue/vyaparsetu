import { NextRequest, NextResponse } from "next/server";
import { getRequestClientMeta } from "./api-response";

interface Bucket {
  count: number;
  resetAt: number;
}

const MAX_BUCKETS = 5000;
const globalForRateLimit = globalThis as unknown as {
  vsRateLimitBuckets?: Map<string, Bucket>;
};

const buckets =
  globalForRateLimit.vsRateLimitBuckets ?? new Map<string, Bucket>();
if (!globalForRateLimit.vsRateLimitBuckets) {
  globalForRateLimit.vsRateLimitBuckets = buckets;
}

function pruneExpired(now: number) {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [k, v] of buckets.entries()) {
    if (v.resetAt <= now) {
      buckets.delete(k);
    }
  }
  while (buckets.size >= MAX_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (!oldestKey) break;
    buckets.delete(oldestKey);
  }
}

/**
 * In-process fixed-window request rate limiter keyed by client IP and route scope.
 */
export function checkRateLimit(
  req: NextRequest,
  opts: { key: string; limit: number; windowMs: number; identifier?: string }
):
  | { allowed: true; remaining: number }
  | { allowed: false; retryAfterSec: number; response: NextResponse } {
  const now = Date.now();
  pruneExpired(now);

  const meta = getRequestClientMeta(req);
  const ip = meta.ipAddress || "unknown";
  const suffix = opts.identifier ? `:${opts.identifier.toLowerCase()}` : "";
  const bucketKey = `${opts.key}:${ip}${suffix}`;

  const current = buckets.get(bucketKey);
  if (!current || current.resetAt <= now) {
    buckets.set(bucketKey, { count: 1, resetAt: now + opts.windowMs });
    return { allowed: true, remaining: Math.max(0, opts.limit - 1) };
  }

  if (current.count >= opts.limit) {
    const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
    return {
      allowed: false,
      retryAfterSec,
      response: NextResponse.json(
        { error: "Too many requests. Please wait a moment and try again." },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfterSec) },
        }
      ),
    };
  }

  current.count += 1;
  return { allowed: true, remaining: Math.max(0, opts.limit - current.count) };
}
