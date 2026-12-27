export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth/auth";
import { db } from "@/db";
import { userProfiles } from "@/db/schema";
import { eq } from "drizzle-orm";
import { toPublicUrl } from "@/lib/storage";
import { verifyMobile2faToken } from "@/lib/mobile2faToken";
import { VAULTR_KDF_ITERATIONS_V1 } from "@vaultr/core";
import { session as sessionTable } from "@/db/schema";
import { trackSession } from "@/lib/sessionMeta";

const Mobile2faBodySchema = z.object({
  code: z.string().trim().min(1, "Verification code is required").max(32),
  twoFactorToken: z.string().min(1, "2FA challenge token is required"),
  isBackupCode: z.boolean().optional(),
  trustDevice: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = Mobile2faBodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const claim = verifyMobile2faToken(parsed.data.twoFactorToken);
    if (!claim) {
      return NextResponse.json(
        { error: "Two-factor challenge expired or invalid. Please sign in again." },
        { status: 401 }
      );
    }

    const forwardHeaders = new Headers(req.headers);
    const existingCookie = forwardHeaders.get("cookie");
    forwardHeaders.set(
      "cookie",
      existingCookie ? `${existingCookie}; ${claim.cookiePair}` : claim.cookiePair
    );

    const authRes = parsed.data.isBackupCode
      ? await auth.api.verifyBackupCode({
          body: { code: parsed.data.code, trustDevice: parsed.data.trustDevice },
          headers: forwardHeaders,
          asResponse: true,
        })
      : await auth.api.verifyTOTP({
          body: { code: parsed.data.code, trustDevice: parsed.data.trustDevice },
          headers: forwardHeaders,
          asResponse: true,
        });

    const data = await authRes.json().catch(() => ({}));
    if (!authRes.ok || !data?.user?.id) {
      return NextResponse.json(
        { error: data?.message || data?.error || "Invalid verification code" },
        { status: authRes.status || 401 }
      );
    }

    const [profile] = await db
      .select({
        avatarUrl: userProfiles.avatarUrl,
        displayName: userProfiles.displayName,
        kdfIterations: userProfiles.kdfIterations,
        kdfSalt: userProfiles.kdfSalt,
        disabled: userProfiles.disabled,
      })
      .from(userProfiles)
      .where(eq(userProfiles.userId, data.user.id))
      .limit(1);

    if (profile?.disabled) {
      return NextResponse.json(
        { error: "This account has been disabled by an administrator" },
        { status: 403 }
      );
    }

    const publicAvatar = profile?.avatarUrl ? toPublicUrl(profile.avatarUrl) : null;
    const responseUser = {
      ...data.user,
      ...(publicAvatar ? { image: publicAvatar, avatarUrl: publicAvatar } : {}),
      ...(profile?.displayName ? { name: profile.displayName } : {}),
      kdfIterations: profile?.kdfIterations ?? VAULTR_KDF_ITERATIONS_V1,
      kdfSalt: profile?.kdfSalt ?? null,
    };

    if (data.token) {
      db.select({ id: sessionTable.id })
        .from(sessionTable)
        .where(eq(sessionTable.token, data.token))
        .limit(1)
        .then(([sess]) => {
          if (sess?.id) {
            void trackSession(sess.id, data.user.id, req);
          }
        })
        .catch(() => {});
    }

    const res = NextResponse.json({
      success: true,
      token: data.token ?? null,
      user: responseUser,
    });
    const setCookie = authRes.headers.get("set-cookie");
    if (setCookie) {
      res.headers.set("set-cookie", setCookie);
    }
    return res;
  } catch (err) {
    console.error("[POST /api/auth/mobile-2fa]", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
