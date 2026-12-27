export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

/**
 * GET /api/auth/mobile-callback
 *
 * Lightweight OAuth bounce callback for native mobile clients.
 * Google Cloud Console requires HTTPS redirect URIs for Web OAuth clients.
 * Google redirects here after user consent:
 *   /api/auth/mobile-callback?code=...&state=<app_return_url>
 *
 * This endpoint immediately redirects (302) back to the mobile app
 * (e.g. exp://... in Expo Go or vaultr:// in standalone builds),
 * allowing WebBrowser.openAuthSessionAsync to intercept the result.
 */
const DEFAULT_APP_CALLBACK = "vaultr://auth-callback";

const mobileCallbackQuerySchema = z.object({
  code: z.string().optional().default(""),
  id_token: z.string().optional().default(""),
  error: z.string().optional().default(""),
  error_description: z.string().optional().default(""),
  state: z.string().optional().default(""),
});

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function parseSafeMobileCallback(rawState: string): URL {
  const fallback = new URL(DEFAULT_APP_CALLBACK);
  if (!rawState || /[\r\n\0\t]/.test(rawState)) {
    return fallback;
  }

  try {
    const parsed = new URL(rawState);
    if (parsed.username || parsed.password) {
      return fallback;
    }

    if (parsed.protocol === "exp:" || parsed.protocol === "vaultr:") {
      return parsed;
    }

    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return parsed;
    }

    return fallback;
  } catch {
    return fallback;
  }
}

export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const rawQuery = {
      code: searchParams.get("code") ?? undefined,
      id_token: searchParams.get("id_token") ?? undefined,
      error: searchParams.get("error") ?? undefined,
      error_description: searchParams.get("error_description") ?? undefined,
      state: searchParams.get("state") ?? undefined,
    };

    const parsedQuery = mobileCallbackQuerySchema.safeParse(rawQuery);
    const {
      code,
      id_token: idToken,
      error: errCode,
      error_description: errorDesc,
      state: rawState,
    } = parsedQuery.success
      ? parsedQuery.data
      : { code: "", id_token: "", error: "", error_description: "", state: "" };

    const error = errorDesc || errCode;

    // Validate the app's return URI strictly using URL parsing before redirecting
    const parsedTarget = parseSafeMobileCallback(rawState);

    if (code) parsedTarget.searchParams.set("code", code);
    if (idToken) parsedTarget.searchParams.set("id_token", idToken);
    if (error) parsedTarget.searchParams.set("error", error);

    const safeTarget = parsedTarget.toString();
    const escapedTarget = escapeHtmlAttr(safeTarget);

    // HTTP 302 Location handles native OS redirect interception; escaped link provides fallback without inline script execution
    return new NextResponse(
      `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${escapedTarget}"></head><body style="background:#09090b;color:#a1a1aa;font-family:sans-serif;text-align:center;padding:40px;"><p>Redirecting back to Vaultr app...</p><p><a href="${escapedTarget}" style="color:#f4f4f5;">Continue to Vaultr</a></p></body></html>`,
      {
        status: 302,
        headers: {
          Location: safeTarget,
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store, max-age=0",
          "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
        },
      }
    );
  } catch (err) {
    console.error("[GET /api/auth/mobile-callback]", err);
    return new NextResponse("OAuth Callback Error", { status: 500 });
  }
}
