export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { verifyUserToken } from "@/lib/auth/verifyUser";
import { db } from "@/db";
import { user, account, session, vaultItems, userProfiles, verification, configStats } from "@/db/schema";
import { eq } from "drizzle-orm";
import { purgeAllBuckets } from "@/lib/storage";

export async function POST(req: NextRequest) {
  try {
    // 1. Verify user authentication
    const authedUser = await verifyUserToken(req);

    // 2. Check admin role
    const [profile] = await db
      .select({ role: userProfiles.role })
      .from(userProfiles)
      .where(eq(userProfiles.userId, authedUser.id));

    if (profile?.role !== "admin") {
      return NextResponse.json({ error: "Forbidden: Admin access required" }, { status: 403 });
    }

    // 3. Check confirmation phrase
    const body = await req.json().catch(() => ({}));
    if (body.confirm !== "TRUNCATE ALL DATA") {
      return NextResponse.json(
        { error: 'Confirmation phrase "TRUNCATE ALL DATA" is required' },
        { status: 400 }
      );
    }

    // 4. Clear database tables in foreign-key order first so DB rollbacks leave S3 untouched
    await db.transaction(async (tx) => {
      await tx.delete(vaultItems);
      await tx.delete(session);
      await tx.delete(account);
      await tx.delete(verification);
      await tx.delete(user);
      await tx
        .insert(configStats)
        .values({ id: 1, totalEntries: 0 })
        .onConflictDoUpdate({
          target: configStats.id,
          set: { totalEntries: 0 },
        });
    });

    // 5. Purge S3 attachments & avatars after DB deletion commits; propagate partial failure
    try {
      await purgeAllBuckets();
    } catch (storageErr) {
      console.error("[truncate POST] storage purge incomplete:", storageErr);
      return NextResponse.json(
        {
          success: false,
          partial: true,
          error:
            "Database tables truncated, but MinIO/S3 object purge failed. Empty the attachments and avatars buckets directly in object storage before reusing this instance.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ success: true, message: "All system data truncated successfully." });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("[truncate POST]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal Server Error" },
      { status: 500 }
    );
  }
}
