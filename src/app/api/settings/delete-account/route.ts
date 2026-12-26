export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { verifyUserToken } from "@/lib/auth/verifyUser";
import { db } from "@/db";
import { user as userTable, vaultItems, userProfiles } from "@/db/schema";
import { eq } from "drizzle-orm";
import { safeError } from "@/lib/safeError";
import { deleteAvatar } from "@/lib/storage";
import { purgeUserAttachmentsOrThrow, StoragePurgeError } from "@/lib/purgeUserStorage";

export async function POST(req: NextRequest) {
  try {
    const user = await verifyUserToken(req);

    // Atomically lock user_profiles row, delete DB records, and purge S3 storage inside one transaction
    // so concurrent uploads block/cascade cleanly and any S3 failure rolls back DB deletion.
    try {
      await db.transaction(async (tx) => {
        await tx
          .select({ userId: userProfiles.userId })
          .from(userProfiles)
          .where(eq(userProfiles.userId, user.id))
          .for("update");

        await tx.delete(vaultItems).where(eq(vaultItems.userId, user.id));
        await tx.delete(userProfiles).where(eq(userProfiles.userId, user.id));
        await tx.delete(userTable).where(eq(userTable.id, user.id));

        await Promise.all([
          deleteAvatar(user.id),
          purgeUserAttachmentsOrThrow(user.id),
        ]);
      });
    } catch (txErr) {
      if (txErr instanceof StoragePurgeError) {
        console.error("[delete-account POST] Storage cleanup failed; DB changes rolled back:", txErr);
        return NextResponse.json(
          { error: "Unable to purge encrypted attachments from storage right now. Your account was not deleted; please retry shortly." },
          { status: 503 }
        );
      }
      throw txErr;
    }

    const response = NextResponse.json({ success: true });
    response.cookies.set("better-auth.session_token", "", { maxAge: 0, path: "/" });
    response.cookies.set("__Secure-better-auth.session_token", "", { maxAge: 0, path: "/" });
    return response;
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("[delete-account POST]", err);
    return NextResponse.json({ error: safeError(err) }, { status: 500 });
  }
}
