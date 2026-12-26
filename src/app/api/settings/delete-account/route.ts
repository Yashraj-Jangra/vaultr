export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { verifyUserToken } from "@/lib/auth/verifyUser";
import { db } from "@/db";
import { user as userTable, vaultItems, userProfiles } from "@/db/schema";
import { eq } from "drizzle-orm";
import { safeError } from "@/lib/safeError";
import { deleteAvatar } from "@/lib/storage";
import { purgeUserAttachmentsOrThrow } from "@/lib/purgeUserStorage";

export async function POST(req: NextRequest) {
  try {
    const user = await verifyUserToken(req);

    // 1. Purge S3 avatar and encrypted attachments first; abort before deleting DB rows if storage fails
    try {
      await Promise.all([
        deleteAvatar(user.id),
        purgeUserAttachmentsOrThrow(user.id),
      ]);
    } catch (storageErr) {
      console.error("[delete-account POST] Storage cleanup failed:", storageErr);
      return NextResponse.json(
        { error: "Unable to purge encrypted attachments from storage right now. Your account was not deleted; please retry shortly." },
        { status: 503 }
      );
    }

    // 2. Atomically remove all DB vault rows and the Better Auth user record inside a single transaction
    //    (cascades sessions, accounts, twoFactor, sessionMeta, supportTickets, vaultAttachments)
    await db.transaction(async (tx) => {
      await tx.delete(vaultItems).where(eq(vaultItems.userId, user.id));
      await tx.delete(userProfiles).where(eq(userProfiles.userId, user.id));
      await tx.delete(userTable).where(eq(userTable.id, user.id));
    });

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
