import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { APIError } from "better-auth/api";
import { db } from "@/db";
import { configSystem, userProfiles } from "@/db/schema";
import { eq } from "drizzle-orm";
import { VAULTR_KDF_ITERATIONS_V1 } from "@vaultr/core";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const [sysConfig] = await db
      .select({ pauseSignups: configSystem.pauseSignups })
      .from(configSystem)
      .where(eq(configSystem.id, 1))
      .limit(1);

    if (sysConfig?.pauseSignups) {
      return NextResponse.json(
        { error: "New account registrations are currently paused by an administrator." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const firstName = typeof body.name === "string" ? body.name.trim() : "";
    const username = typeof body.username === "string" ? body.username.trim() : "";
    const displayName = username || firstName;

    const data = await auth.api.signUpEmail({
      body: {
        email: body.email,
        password: body.password,
        name: displayName || body.email,
      },
      headers: req.headers,
    });

    if (data?.user?.id) {
      await db
        .insert(userProfiles)
        .values({
          userId: data.user.id,
          firstName: firstName || null,
          displayName: displayName || null,
          kdfIterations: VAULTR_KDF_ITERATIONS_V1,
        })
        .onConflictDoUpdate({
          target: userProfiles.userId,
          set: {
            ...(firstName ? { firstName } : {}),
            ...(displayName ? { displayName } : {}),
          },
        });
    }

    return NextResponse.json({
      ...data,
      user: data?.user
        ? {
            ...data.user,
            kdfIterations: VAULTR_KDF_ITERATIONS_V1,
            kdfSalt: null,
          }
        : data?.user,
    });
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
    console.error("[mobile-register]", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
