import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth/auth";
import { APIError } from "better-auth/api";
import { db } from "@/db";
import { configSystem, user as userTable, userProfiles } from "@/db/schema";
import { eq } from "drizzle-orm";
import { VAULTR_KDF_ITERATIONS_V1 } from "@vaultr/core";

export const runtime = "nodejs";

const MobileRegisterBodySchema = z.object({
  email: z.string().trim().min(1, "Email is required"),
  password: z.string().min(1, "Password is required"),
  name: z.string().nullable().optional(),
  username: z.string().nullable().optional(),
});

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

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const parsed = MobileRegisterBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const firstName = parsed.data.name ? parsed.data.name.trim() : "";
    const username = parsed.data.username ? parsed.data.username.trim() : "";
    const displayName = username || firstName;

    const data = await auth.api.signUpEmail({
      body: {
        email: parsed.data.email,
        password: parsed.data.password,
        name: displayName || parsed.data.email,
      },
      headers: req.headers,
    });

    if (data?.user?.id) {
      try {
        const [persistedUser] = await db
          .select({ id: userTable.id })
          .from(userTable)
          .where(eq(userTable.id, data.user.id))
          .limit(1);

        if (persistedUser) {
          const updateSet: { firstName?: string; displayName?: string } = {
            ...(firstName ? { firstName } : {}),
            ...(displayName ? { displayName } : {}),
          };
          const baseInsert = db.insert(userProfiles).values({
            userId: data.user.id,
            firstName: firstName || null,
            displayName: displayName || null,
            kdfIterations: VAULTR_KDF_ITERATIONS_V1,
          });

          if (Object.keys(updateSet).length > 0) {
            await baseInsert.onConflictDoUpdate({
              target: userProfiles.userId,
              set: updateSet,
            });
          } else {
            await baseInsert.onConflictDoNothing({ target: userProfiles.userId });
          }
        }
      } catch (profileErr) {
        console.warn("[mobile-register] Profile persistence after signup failed cleanly:", profileErr);
      }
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
