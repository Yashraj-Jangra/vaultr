export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyUserToken } from "@/lib/auth/verifyUser";
import { verifyOtp } from "@/lib/linkOtpStore";
import { auth } from "@/lib/auth/auth";
import { safeError } from "@/lib/safeError";
import { rateLimit, getRateLimitHeaders, getClientIp } from "@/lib/rateLimit";

const RATE_LIMIT_OPTIONS = {
  limit: 5,
  windowMs: 10 * 60 * 1000, // 5 attempts per 10 minutes
};

const verifyBodySchema = z.object({
  otp: z.string().trim().min(1, "Verification code is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export async function POST(req: NextRequest) {
  try {
    const user = await verifyUserToken(req);

    const clientIp = getClientIp(req);
    const userRl = rateLimit(`link_password_verify:user:${user.id}`, RATE_LIMIT_OPTIONS);
    if (!userRl.success) {
      return NextResponse.json(
        { error: "Too many verification attempts. Please wait before trying again." },
        { status: 429, headers: getRateLimitHeaders(userRl) }
      );
    }

    if (clientIp) {
      const ipRl = rateLimit(`link_password_verify:ip:${clientIp}`, {
        limit: RATE_LIMIT_OPTIONS.limit * 2,
        windowMs: RATE_LIMIT_OPTIONS.windowMs,
      });
      if (!ipRl.success) {
        return NextResponse.json(
          { error: "Too many verification attempts. Please wait before trying again." },
          { status: 429, headers: getRateLimitHeaders(ipRl) }
        );
      }
    }
    const headers = getRateLimitHeaders(userRl);

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400, headers });
    }

    const parsed = verifyBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || "Invalid verification request";
      return NextResponse.json({ error: msg }, { status: 400, headers });
    }

    const { otp, password } = parsed.data;

    const isValid = await verifyOtp(user.id, otp);
    if (!isValid) {
      return NextResponse.json({ error: "Invalid or expired verification code" }, { status: 400, headers });
    }

    // Call Better Auth to assign/link a password to this account
    await auth.api.setPassword({
      body: {
        newPassword: password,
      },
      headers: req.headers,
    });

    return NextResponse.json({ success: true }, { headers });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("[verify POST]", err);
    return NextResponse.json({ error: safeError(err) }, { status: 500 });
  }
}
