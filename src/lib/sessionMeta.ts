/**
 * src/lib/sessionMeta.ts
 *
 * Session metadata layer — extends Better Auth sessions with device info,
 * geo-location, and last-active tracking that Better Auth doesn't provide.
 *
 * Design decisions (from config):
 *  - Device parsing: ua-parser-js
 *  - Geo-location:  ip-api.com (free, no key, fire-and-forget)
 *  - Last-active:   DB-level 5-minute throttle (WHERE last_active_at < NOW() - 5min)
 *  - Idle expiry:   30 days — sessions idle longer are cleaned on next list call
 */

import { UAParser } from "ua-parser-js";
import { db } from "@/db";
import { session, sessionMeta, user, userProfiles } from "@/db/schema";
import { eq, and, sql, lt, ne, inArray, or } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { getClientIp } from "@/lib/getClientIp";
import { VAULTR_SESSION_EXPIRES_IN_MS } from "@vaultr/core";

// ── Private IP ranges — skip geo-lookup for these ────────────────────────────
const PRIVATE_RANGES = [
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^::1$/,
  /^fc00:/i,
  /^fe80:/i,
];

function isPrivateIp(ip: string): boolean {
  return PRIVATE_RANGES.some((r) => r.test(ip));
}

// ── Device name parsing ───────────────────────────────────────────────────────
export function parseDeviceName(userAgent: string | null | undefined): {
  deviceName: string;
  browser: string;
  os: string;
  isMobile: boolean;
  clientType: "mobile_app" | "mobile_browser" | "desktop_web";
} {
  if (!userAgent) {
    return {
      deviceName: "Unknown Device",
      browser: "Unknown",
      os: "Unknown",
      isMobile: false,
      clientType: "desktop_web",
    };
  }

  const isNativeApp = /VaultrMobile|Dalvik|okhttp|Expo/i.test(userAgent);
  const parser = new UAParser(userAgent);
  const b = parser.getBrowser();
  const o = parser.getOS();
  const device = parser.getDevice();

  const isMobileDevice =
    isNativeApp ||
    device.type === "mobile" ||
    device.type === "tablet" ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent);

  let browserStr = [b.name, b.major ? b.major : b.version?.split(".")[0]]
    .filter(Boolean)
    .join(" ");

  let osStr = [o.name, o.version].filter(Boolean).join(" ");

  if (isNativeApp) {
    const platform = /iOS/i.test(userAgent) ? "iOS" : "Android";
    browserStr = "Vaultr Mobile App";
    osStr = osStr || platform;
    return {
      deviceName: `Vaultr Mobile App (${osStr})`,
      browser: browserStr,
      os: osStr,
      isMobile: true,
      clientType: "mobile_app",
    };
  }

  browserStr = browserStr || "Unknown Browser";
  osStr = osStr || "Unknown OS";

  const clientType = isMobileDevice ? "mobile_browser" : "desktop_web";

  return {
    deviceName: `${browserStr} on ${osStr}`,
    browser: browserStr,
    os: osStr,
    isMobile: isMobileDevice,
    clientType,
  };
}

// ── Resolve real session ID ─────────────────────────────────────────────────────
// Better Auth with cookieCache returns `session.id` = the session token value
// (the 32-char cookie string) instead of the actual DB primary key. This query
// handles both cases in one round-trip so callers always get the real FK-safe id.

export async function resolveSessionId(idOrToken: string): Promise<string | null> {
  if (!idOrToken) return null;
  const [found] = await db
    .select({ id: session.id })
    .from(session)
    .where(or(eq(session.id, idOrToken), eq(session.token, idOrToken)))
    .limit(1);
  return found?.id ?? null;
}

// ── Geo-lookup via ip-api.com ─────────────────────────────────────────────────
async function lookupGeo(ip: string): Promise<{ country: string; city: string } | null> {
  if (!ip || isPrivateIp(ip)) return null;
  try {
    const res = await fetch(
      `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,city`,
      { signal: AbortSignal.timeout(3000) }
    );
    if (!res.ok) return null;
    const data = await res.json() as { status: string; country?: string; city?: string };
    if (data.status !== "success") return null;
    const cleanGeo = (v: unknown) =>
      typeof v === "string" ? v.replace(/[\r\n<>"]/g, "").trim().slice(0, 100) : "";
    return {
      country: cleanGeo(data.country),
      city:    cleanGeo(data.city),
    };
  } catch {
    return null;
  }
}

// ── Upsert session meta ───────────────────────────────────────────────────────
// Called from verifyUserToken on every authenticated request.
// Creates the row on first call; throttles last_active_at updates to 5 min
// at the DB level so concurrent requests don't all write.

export async function trackSession(
  realSessionId: string,
  userId: string,
  req: NextRequest
): Promise<void> {
  const ip = getClientIp(req) ?? null;
  const ua = req.headers.get("user-agent");
  const { deviceName, browser, os } = parseDeviceName(ua);

  try {
    const insertedRows = await db
      .insert(sessionMeta)
      .values({
        sessionId:    realSessionId,
        userId,
        deviceName,
        browser,
        os,
        ipAddress:    ip,
        lastActiveAt: sql`NOW()`,
        createdAt:    sql`NOW()`,
      })
      .onConflictDoNothing({ target: sessionMeta.sessionId })
      .returning({ sessionId: sessionMeta.sessionId });

    const isBrandNewSession = insertedRows.length > 0;

    if (!isBrandNewSession) {
      await db
        .update(sessionMeta)
        .set({
          lastActiveAt: sql`CASE WHEN ${sessionMeta.lastActiveAt} < NOW() - INTERVAL '5 minutes' THEN NOW() ELSE ${sessionMeta.lastActiveAt} END`,
        })
        .where(eq(sessionMeta.sessionId, realSessionId));
    } else {
      // Trigger new device alert email if user has enabled alerts and hasn't signed in from this device/IP already
      void notifyNewDeviceIfNeeded({ realSessionId, userId, deviceName, ip });
    }

    // Geo-lookup: fire-and-forget only on first insert (skip if we already have geo)
    if (ip && !isPrivateIp(ip)) {
      const [existing] = await db
        .select({ country: sessionMeta.country })
        .from(sessionMeta)
        .where(eq(sessionMeta.sessionId, realSessionId))
        .limit(1);

      if (!existing?.country) {
        lookupGeo(ip).then(async (geo) => {
          if (!geo) return;
          await db
            .update(sessionMeta)
            .set({ country: geo.country, city: geo.city })
            .where(eq(sessionMeta.sessionId, realSessionId));
        }).catch(() => { /* non-critical */ });
      }
    }
  } catch (err) {
    console.error("[sessionMeta] trackSession failed:", err);
  }
}

async function notifyNewDeviceIfNeeded(params: {
  realSessionId: string;
  userId: string;
  deviceName: string;
  ip: string | null;
}) {
  try {
    const [profile] = await db
      .select({ newDeviceEmailAlert: userProfiles.newDeviceEmailAlert })
      .from(userProfiles)
      .where(eq(userProfiles.userId, params.userId))
      .limit(1);

    if (profile?.newDeviceEmailAlert === false) return;

    const [priorMatch] = await db
      .select({ sessionId: sessionMeta.sessionId })
      .from(sessionMeta)
      .where(
        and(
          eq(sessionMeta.userId, params.userId),
          ne(sessionMeta.sessionId, params.realSessionId),
          eq(sessionMeta.deviceName, params.deviceName),
          ...(params.ip ? [eq(sessionMeta.ipAddress, params.ip)] : [])
        )
      )
      .limit(1);

    if (priorMatch) return;

    const [accountUser] = await db
      .select({ email: user.email })
      .from(user)
      .where(eq(user.id, params.userId))
      .limit(1);

    if (!accountUser?.email) return;

    let locationLabel = params.ip || "Unknown location";
    if (params.ip && !isPrivateIp(params.ip)) {
      const geo = await lookupGeo(params.ip);
      if (geo) {
        const parts = [geo.city, geo.country].filter(Boolean).join(", ");
        if (parts) locationLabel = `${parts} (${params.ip})`;
      }
    }

    const appUrl = (
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.BETTER_AUTH_URL ||
      "https://vaultr.app"
    ).replace(/\/$/, "");

    const { sendTemplatedEmail } = await import("@/lib/emailTemplates");
    await sendTemplatedEmail({
      templateKey: "new_device_alert",
      to: accountUser.email,
      vars: {
        DEVICE_NAME: params.deviceName,
        LOCATION: locationLabel,
        TIME: new Date().toUTCString(),
        SECURITY_URL: `${appUrl}/settings/security`,
      },
    });
  } catch (err) {
    console.warn("[sessionMeta] newDeviceEmailAlert failed:", err);
  }
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface SessionWithMeta {
  sessionId:     string;
  createdAt:     Date;
  expiresAt:     Date;
  isCurrent:     boolean;
  deviceName:    string;
  browser:       string;
  os:            string;
  isMobile:      boolean;
  clientType:    "mobile_app" | "mobile_browser" | "desktop_web";
  ipAddress:     string | null;
  country:       string | null;
  city:          string | null;
  lastActiveAt:  Date | null;
}

export interface AdminSessionRow extends SessionWithMeta {
  userId:      string;
  userEmail:   string;
  userName:    string;
}

// ── List sessions for a user ──────────────────────────────────────────────────

export async function getUserSessions(
  userId: string,
  currentSessionId: string
): Promise<SessionWithMeta[]> {
  const IDLE_CUTOFF = new Date(Date.now() - VAULTR_SESSION_EXPIRES_IN_MS);

  const rows = await db
    .select({
      sessionId:    session.id,
      createdAt:    session.createdAt,
      expiresAt:    session.expiresAt,
      deviceName:   sessionMeta.deviceName,
      browser:      sessionMeta.browser,
      os:           sessionMeta.os,
      ipAddress:    sessionMeta.ipAddress,
      country:      sessionMeta.country,
      city:         sessionMeta.city,
      lastActiveAt: sessionMeta.lastActiveAt,
    })
    .from(session)
    .leftJoin(sessionMeta, eq(session.id, sessionMeta.sessionId))
    .where(
      and(
        eq(session.userId, userId),
        // Filter out expired sessions
        sql`${session.expiresAt} > NOW()`,
        // Filter out sessions idle more than 30 days
        sql`COALESCE(${sessionMeta.lastActiveAt}, ${session.createdAt}) > ${IDLE_CUTOFF.toISOString()}`
      )
    )
    .orderBy(sql`COALESCE(${sessionMeta.lastActiveAt}, ${session.createdAt}) DESC`);

  return rows.map((r) => {
    const osLower = (r.os || "").toLowerCase();
    const browserLower = (r.browser || "").toLowerCase();
    const devLower = (r.deviceName || "").toLowerCase();

    const isMobileApp = browserLower.includes("vaultr mobile") || devLower.includes("vaultr mobile");
    const isMobileDevice = isMobileApp || osLower.includes("android") || osLower.includes("iphone") || osLower.includes("ipad") || devLower.includes("mobile");
    const clientType = isMobileApp ? "mobile_app" : isMobileDevice ? "mobile_browser" : "desktop_web";

    return {
      sessionId:    r.sessionId,
      createdAt:    r.createdAt,
      expiresAt:    r.expiresAt,
      isCurrent:    r.sessionId === currentSessionId,
      deviceName:   r.deviceName ?? "Unknown Device",
      browser:      r.browser    ?? "Unknown",
      os:           r.os         ?? "Unknown",
      isMobile:     isMobileDevice,
      clientType,
      ipAddress:    r.ipAddress  ?? null,
      country:      r.country    ?? null,
      city:         r.city       ?? null,
      lastActiveAt: r.lastActiveAt ?? null,
    };
  });
}

// ── List ALL sessions (admin view) ────────────────────────────────────────────

export async function getAllSessions(opts: {
  limit:   number;
  offset:  number;
  search?: string;
}): Promise<{ sessions: AdminSessionRow[]; total: number }> {
  const { limit, offset, search } = opts;

  const baseConditions = [sql`${session.expiresAt} > NOW()`];
  if (search) {
    const like = `%${search.toLowerCase()}%`;
    baseConditions.push(
      sql`(LOWER(${user.email}) LIKE ${like} OR LOWER(${user.name}) LIKE ${like})`
    );
  }

  const whereClause = baseConditions.reduce((acc, c) => sql`${acc} AND ${c}`);

  const [countRow] = await db
    .select({ count: sql<string>`COUNT(*)` })
    .from(session)
    .innerJoin(user, eq(session.userId, user.id))
    .where(whereClause);

  const total = parseInt(countRow?.count ?? "0", 10);

  const rows = await db
    .select({
      sessionId:    session.id,
      createdAt:    session.createdAt,
      expiresAt:    session.expiresAt,
      userId:       user.id,
      userEmail:    user.email,
      userName:     user.name,
      deviceName:   sessionMeta.deviceName,
      browser:      sessionMeta.browser,
      os:           sessionMeta.os,
      ipAddress:    sessionMeta.ipAddress,
      country:      sessionMeta.country,
      city:         sessionMeta.city,
      lastActiveAt: sessionMeta.lastActiveAt,
    })
    .from(session)
    .innerJoin(user, eq(session.userId, user.id))
    .leftJoin(sessionMeta, eq(session.id, sessionMeta.sessionId))
    .where(whereClause)
    .orderBy(sql`COALESCE(${sessionMeta.lastActiveAt}, ${session.createdAt}) DESC`)
    .limit(limit)
    .offset(offset);

  return {
    total,
    sessions: rows.map((r) => {
      const osLower = (r.os || "").toLowerCase();
      const browserLower = (r.browser || "").toLowerCase();
      const devLower = (r.deviceName || "").toLowerCase();

      const isMobileApp = browserLower.includes("vaultr mobile") || devLower.includes("vaultr mobile");
      const isMobileDevice = isMobileApp || osLower.includes("android") || osLower.includes("iphone") || osLower.includes("ipad") || devLower.includes("mobile");
      const clientType = isMobileApp ? "mobile_app" : isMobileDevice ? "mobile_browser" : "desktop_web";

      return {
        sessionId:    r.sessionId,
        createdAt:    r.createdAt,
        expiresAt:    r.expiresAt,
        isCurrent:    false,
        userId:       r.userId,
        userEmail:    r.userEmail,
        userName:     r.userName,
        deviceName:   r.deviceName ?? "Unknown Device",
        browser:      r.browser    ?? "Unknown",
        os:           r.os         ?? "Unknown",
        isMobile:     isMobileDevice,
        clientType,
        ipAddress:    r.ipAddress  ?? null,
        country:      r.country    ?? null,
        city:         r.city       ?? null,
        lastActiveAt: r.lastActiveAt ?? null,
      };
    }),
  };
}

// ── Terminate a single session ────────────────────────────────────────────────

export async function terminateSession(sessionId: string): Promise<void> {
  // Deleting from Better Auth's session table cascades to session_meta
  await db.delete(session).where(eq(session.id, sessionId));
}

// ── Terminate all sessions for a user (except optionally the current one) ─────

export async function terminateUserSessions(
  userId: string,
  exceptSessionId?: string
): Promise<{ terminated: number }> {
  const conditions = [eq(session.userId, userId)];
  
  // Build query based on whether we're excluding current session
  const rows = await db
    .select({ id: session.id })
    .from(session)
    .where(eq(session.userId, userId));

  const toDelete = exceptSessionId
    ? rows.filter((r) => r.id !== exceptSessionId).map((r) => r.id)
    : rows.map((r) => r.id);

  if (toDelete.length > 0) {
    await db.delete(session).where(inArray(session.id, toDelete));
  }

  return { terminated: toDelete.length };
}

// ── Get session count per user (for admin user list badge) ───────────────────

export async function getActiveSessionCounts(userIds: string[]): Promise<Record<string, number>> {
  if (userIds.length === 0) return {};

  const rows = await db
    .select({
      userId: session.userId,
      count:  sql<string>`COUNT(*)`,
    })
    .from(session)
    .where(
      and(
        inArray(session.userId, userIds),
        sql`${session.expiresAt} > NOW()`
      )
    )
    .groupBy(session.userId);

  return Object.fromEntries(rows.map((r) => [r.userId, parseInt(r.count, 10)]));
}
