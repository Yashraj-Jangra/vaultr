import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { auth } from "@/lib/auth/auth";

export interface Mobile2faClaim {
  cookiePair: string;
  exp: number;
}

let ephemeralSecret: Buffer | null = null;

function getSecret(): Buffer | string {
  const configured = (process.env.BETTER_AUTH_SECRET || process.env.AUTH_SECRET || "").trim();
  if (configured) return configured;
  if (!ephemeralSecret) {
    ephemeralSecret = randomBytes(32);
  }
  return ephemeralSecret;
}

function sign(payloadB64: string): Buffer {
  return createHmac("sha256", getSecret()).update(payloadB64).digest();
}

export function createMobile2faToken(cookiePair: string, ttlMs = 10 * 60 * 1000): string {
  const payload: Mobile2faClaim = {
    cookiePair,
    exp: Date.now() + ttlMs,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sigB64 = sign(payloadB64).toString("base64url");
  return `${payloadB64}.${sigB64}`;
}

export function verifyMobile2faToken(token: string): Mobile2faClaim | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expected = sign(payloadB64);
  const actual = Buffer.from(sigB64, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return null;
  }

  try {
    const claim = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as Mobile2faClaim;
    if (!claim || typeof claim.cookiePair !== "string" || typeof claim.exp !== "number" || claim.exp < Date.now()) {
      return null;
    }
    return claim;
  } catch {
    return null;
  }
}

/** Extracts `name=value` cookie pair for Better Auth's `two_factor` cookie from a `Response` header list. */
export function extractTwoFactorCookiePair(headers: Headers): string | null {
  const rawList: string[] =
    typeof (headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === "function"
      ? (headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
      : (headers.get("set-cookie") ? [headers.get("set-cookie")!] : []);

  for (const header of rawList) {
    const match = header.match(/((?:__Secure-)?better-auth\.two_factor=[^;\s]+)/i);
    if (match) return match[1];
  }
  return null;
}

/** Mints a genuine Better Auth verification record & signed two-factor cookie pair (used by OAuth 2FA). */
export async function issueBetterAuthTwoFactorCookie(userId: string): Promise<string> {
  const ctx = await auth.$context;
  const maxAge = 600;
  const twoFactorCookie = ctx.createAuthCookie("two_factor", { maxAge });
  const identifier = `2fa-${randomBytes(16).toString("hex")}`;
  const expiresAt = new Date(Date.now() + maxAge * 1000);

  await Promise.all([
    ctx.internalAdapter.createVerificationValue({
      value: userId,
      identifier,
      expiresAt,
    }),
    // Initialize companion attempt counter required by Better Auth two-factor verification
    ctx.internalAdapter.createVerificationValue({
      value: "0",
      identifier: `2fa-attempts-${identifier}`,
      expiresAt,
    }),
  ]);

  const sig = createHmac("sha256", ctx.secret).update(identifier).digest("base64");
  const signedVal = encodeURIComponent(`${identifier}.${sig}`);
  return `${twoFactorCookie.name}=${signedVal}`;
}
