import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { userProfiles } from "@/db/schema";
import { eq } from "drizzle-orm";
import { toPublicUrl } from "@/lib/storage";
import { auth } from "@/lib/auth/auth";
import { APIError } from "better-auth/api";
import { VAULTR_KDF_ITERATIONS_V1 } from "@vaultr/core";
import { session as sessionTable } from "@/db/schema";
import { trackSession } from "@/lib/sessionMeta";
import {
  createMobile2faToken,
  extractTwoFactorCookiePair,
} from "@/lib/mobile2faToken";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawRes = await auth.api.signInEmail({
      body,
      headers: req.headers,
      asResponse: true,
    });

    const data = await rawRes.json().catch(() => ({}));
    if (!rawRes.ok) {
      return NextResponse.json(
        {
          error: data?.message ?? data?.error ?? "Invalid email or password.",
          ...(data?.code ? { code: data.code } : {}),
        },
        { status: rawRes.status }
      );
    }

    // Handle Better Auth 2FA challenge cleanly without crashing on data.user
    if (data?.twoFactorRedirect) {
      const cookiePair = extractTwoFactorCookiePair(rawRes.headers);
      if (!cookiePair) {
        return NextResponse.json(
          { error: "Unable to initialize two-factor challenge." },
          { status: 500 }
        );
      }
      const twoFactorToken = createMobile2faToken(cookiePair);
      const challengeRes = NextResponse.json({
        twoFactorRequired: true,
        twoFactorRedirect: true,
        twoFactorMethods: data.twoFactorMethods ?? ["totp"],
        twoFactorToken,
      });
      const setCookie = rawRes.headers.get("set-cookie");
      if (setCookie) {
        challengeRes.headers.set("set-cookie", setCookie);
      }
      return challengeRes;
    }

    if (!data?.user?.id) {
      return NextResponse.json(
        { error: "Authentication response did not include a user profile." },
        { status: 500 }
      );
    }

    const responseUser: typeof data.user & {
      avatarUrl?: string | null;
      kdfIterations?: number;
      kdfSalt?: string | null;
    } = {
      ...data.user,
    };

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
        { error: "This account has been disabled by an administrator." },
        { status: 403 }
      );
    }

    if (profile?.avatarUrl) {
      const publicAvatar = toPublicUrl(profile.avatarUrl);
      if (publicAvatar) {
        responseUser.image = publicAvatar;
        responseUser.avatarUrl = publicAvatar;
      }
    }
    if (profile?.displayName) {
      responseUser.name = profile.displayName;
    }
    responseUser.kdfIterations = profile?.kdfIterations ?? VAULTR_KDF_ITERATIONS_V1;
    responseUser.kdfSalt = profile?.kdfSalt ?? null;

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

    const okRes = NextResponse.json({ ...data, user: responseUser });
    const setCookie = rawRes.headers.get("set-cookie");
    if (setCookie) {
      okRes.headers.set("set-cookie", setCookie);
    }
    return okRes;
  } catch (err: unknown) {
    if (err instanceof APIError) {
      return NextResponse.json(
        {
          error: err.body?.message ?? err.message,
          ...(err.body?.code ? { code: err.body.code } : {}),
        },
        { status: err.statusCode }
      );
    }
    console.error("[mobile-login]", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
