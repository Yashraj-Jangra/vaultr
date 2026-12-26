/**
 * src/lib/rateLimit.ts
 *
 * Lightweight, zero-dependency sliding-window rate limiter for Next.js API routes.
 * Tracks request timestamps in memory per key, automatically sweeps expired entries,
 * and produces standard RFC-compliant rate limit headers.
 *
 * Deployment note (#31): this store is process-local (suited for single-instance
 * self-hosted Docker deployments). Multi-instance horizontal scaling requires a
 * shared Redis/Postgres-backed rate-limit store so quotas synchronize across nodes.
 */

import { NextRequest } from "next/server";

interface RateLimitOptions {
  /** Maximum allowed requests within windowMs */
  limit: number;
  /** Window size in milliseconds */
  windowMs: number;
}

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number; // Unix timestamp in seconds when window resets
  retryAfter: number; // Seconds until next permitted request
}

interface WindowBucket {
  timestamps: number[];
  expiresAt: number;
}

const store = new Map<string, WindowBucket>();

// Cap in-memory bucket cardinality and run periodic GC to prevent memory-exhaustion DoS
const CLEANUP_INTERVAL_MS = 60_000;
const MAX_BUCKETS = 10_000;
let lastCleanup = Date.now();

function cleanupExpired(force = false) {
  const now = Date.now();
  if (!force && now - lastCleanup < CLEANUP_INTERVAL_MS) return;
  lastCleanup = now;

  for (const [key, bucket] of store.entries()) {
    if (bucket.expiresAt <= now) {
      store.delete(key);
    }
  }
}

function isValidIpToken(value: string | undefined | null): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 64) return false;
  return /^[0-9a-fA-F:.]+$/.test(trimmed);
}

/**
 * Extracts a verified client IP address only when socket metadata is present or when an
 * explicit `TRUSTED_PROXY` boundary (`cloudflare`, `vercel`, `traefik`, `nginx`, `true`)
 * is configured. Returns `null` when unavailable so unrelated direct users never share
 * a fake `"127.0.0.1"` rate-limit bucket.
 */
export function getClientIp(req: NextRequest | Headers): string | null {
  const headers = req instanceof Headers ? req : req.headers;
  const trustedProxy = process.env.TRUSTED_PROXY?.trim().toLowerCase() || "";

  if (trustedProxy === "cloudflare") {
    const cfIp = headers.get("cf-connecting-ip");
    if (isValidIpToken(cfIp)) return cfIp.trim();
  } else if (trustedProxy === "vercel") {
    const vercelIp = headers.get("x-vercel-forwarded-for")?.split(",").pop();
    if (isValidIpToken(vercelIp)) return vercelIp.trim();
  } else if (trustedProxy === "traefik") {
    const forwarded = headers.get("x-forwarded-for");
    if (forwarded) {
      const leftmost = forwarded.split(",")[0]?.trim();
      if (isValidIpToken(leftmost)) return leftmost;
    }
    const realIp = headers.get("x-real-ip");
    if (isValidIpToken(realIp)) return realIp.trim();
  } else if (trustedProxy === "nginx") {
    const realIp = headers.get("x-real-ip");
    if (isValidIpToken(realIp)) return realIp.trim();
    const forwarded = headers.get("x-forwarded-for");
    if (forwarded) {
      const rightmost = forwarded.split(",").map((s) => s.trim()).filter(Boolean).pop();
      if (isValidIpToken(rightmost)) return rightmost;
    }
  } else if (trustedProxy === "true" || trustedProxy === "reverse-proxy") {
    const forwarded = headers.get("x-forwarded-for");
    if (forwarded) {
      const rightmost = forwarded.split(",").map((s) => s.trim()).filter(Boolean).pop();
      if (isValidIpToken(rightmost)) return rightmost;
    }
  }

  const reqAny = req as { ip?: unknown; socket?: { remoteAddress?: unknown } };
  const directCandidate =
    typeof reqAny.ip === "string"
      ? reqAny.ip
      : typeof reqAny.socket?.remoteAddress === "string"
        ? reqAny.socket.remoteAddress
        : null;
  if (directCandidate) {
    const cleaned = directCandidate.replace(/^::ffff:/, "").trim();
    if (isValidIpToken(cleaned)) return cleaned;
  }

  return null;
}

/**
 * Checks and records a rate limit hit for the given key using a sliding window.
 */
export function rateLimit(key: string, options: RateLimitOptions): RateLimitResult {
  cleanupExpired();

  const now = Date.now();
  const windowStart = now - options.windowMs;

  let bucket = store.get(key);
  if (!bucket) {
    if (store.size >= MAX_BUCKETS) {
      cleanupExpired(true);
      if (store.size >= MAX_BUCKETS) {
        const oldestKey = store.keys().next().value;
        if (oldestKey !== undefined) {
          store.delete(oldestKey);
        }
      }
    }
    bucket = { timestamps: [], expiresAt: now + options.windowMs };
    store.set(key, bucket);
  } else {
    // Refresh insertion order for LRU behavior
    store.delete(key);
    store.set(key, bucket);
  }

  // Filter timestamps outside current window
  bucket.timestamps = bucket.timestamps.filter((ts) => ts > windowStart);
  bucket.expiresAt = now + options.windowMs;

  const count = bucket.timestamps.length;
  const remaining = Math.max(0, options.limit - count);
  const oldestTimestamp = bucket.timestamps[0] ?? now;
  const resetMs = oldestTimestamp + options.windowMs;
  const resetSeconds = Math.ceil(resetMs / 1000);
  const retryAfterSeconds = Math.max(1, Math.ceil((resetMs - now) / 1000));

  if (count >= options.limit) {
    return {
      success: false,
      limit: options.limit,
      remaining: 0,
      reset: resetSeconds,
      retryAfter: retryAfterSeconds,
    };
  }

  // Record this hit
  bucket.timestamps.push(now);

  return {
    success: true,
    limit: options.limit,
    remaining: remaining - 1,
    reset: resetSeconds,
    retryAfter: 0,
  };
}

/**
 * Formats rate limit result into standard response headers.
 */
export function getRateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    "RateLimit-Limit": String(result.limit),
    "RateLimit-Remaining": String(result.remaining),
    "RateLimit-Reset": String(result.reset),
  };
  if (!result.success) {
    headers["Retry-After"] = String(result.retryAfter);
  }
  return headers;
}
