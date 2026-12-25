export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/auth/verifyAdmin";
import { auth } from "@/lib/auth/auth";
import { db } from "@/db";
import { userProfiles } from "@/db/schema";
import * as schema from "@/db/schema";
import { eq } from "drizzle-orm";
import { auditLog } from "@/lib/auditLog";
import { getClientIp } from "@/lib/getClientIp";
import { deleteAvatar, deleteAllUserAttachments } from "@/lib/storage";

const SELF_PROTECTED_ACTIONS = new Set(["disable", "demote", "delete"]);

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ uid: string }> }  // Next.js 16 — dynamic params are Promises
) {
  try {
    const adminUser = await verifyAdminToken(req);
    const { uid } = await params;

    let body: { action?: unknown };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
    }

    const action = typeof body?.action === "string" ? body.action : "";
    if (!action) {
      return NextResponse.json({ error: "Action is required" }, { status: 400 });
    }

    if (uid === adminUser.id && SELF_PROTECTED_ACTIONS.has(action)) {
      return NextResponse.json(
        { error: `Administrators cannot perform "${action}" on their own active account.` },
        { status: 400 }
      );
    }

    const clientIp = getClientIp(req);

    switch (action) {
      case "disable":
        await db.transaction(async (tx) => {
          await tx
            .insert(userProfiles)
            .values({ userId: uid, disabled: true })
            .onConflictDoUpdate({
              target: userProfiles.userId,
              set: { disabled: true },
            });
          await tx
            .update(schema.user)
            .set({ banned: true, banReason: "Account disabled by administrator", banExpires: null })
            .where(eq(schema.user.id, uid));
          await tx.delete(schema.session).where(eq(schema.session.userId, uid));
        });
        auditLog({
          event: "admin.user.disabled",
          uid: adminUser.id,
          email: adminUser.email ?? undefined,
          ip: clientIp,
          meta: { targetUserId: uid },
        });
        return NextResponse.json({ success: true, message: "User disabled and active sessions revoked" });

      case "enable":
        await db.transaction(async (tx) => {
          await tx
            .insert(userProfiles)
            .values({ userId: uid, disabled: false })
            .onConflictDoUpdate({
              target: userProfiles.userId,
              set: { disabled: false },
            });
          await tx
            .update(schema.user)
            .set({ banned: false, banReason: null, banExpires: null })
            .where(eq(schema.user.id, uid));
        });
        auditLog({
          event: "admin.user.enabled",
          uid: adminUser.id,
          email: adminUser.email ?? undefined,
          ip: clientIp,
          meta: { targetUserId: uid },
        });
        return NextResponse.json({ success: true, message: "User enabled" });

      case "promote":
        await db.transaction(async (tx) => {
          await tx
            .insert(userProfiles)
            .values({ userId: uid, role: "admin" })
            .onConflictDoUpdate({
              target: userProfiles.userId,
              set: { role: "admin" },
            });
          await tx.update(schema.user).set({ role: "admin" }).where(eq(schema.user.id, uid));
        });
        auditLog({
          event: "admin.user.promoted",
          uid: adminUser.id,
          email: adminUser.email ?? undefined,
          ip: clientIp,
          meta: { targetUserId: uid, role: "admin" },
        });
        return NextResponse.json({ success: true, message: "User promoted to admin" });

      case "demote":
        await db.transaction(async (tx) => {
          await tx
            .insert(userProfiles)
            .values({ userId: uid, role: "user" })
            .onConflictDoUpdate({
              target: userProfiles.userId,
              set: { role: "user" },
            });
          await tx.update(schema.user).set({ role: "user" }).where(eq(schema.user.id, uid));
        });
        auditLog({
          event: "admin.user.demoted",
          uid: adminUser.id,
          email: adminUser.email ?? undefined,
          ip: clientIp,
          meta: { targetUserId: uid, role: "user" },
        });
        return NextResponse.json({ success: true, message: "User demoted from admin" });

      case "revoke_sessions":
        await db.delete(schema.session).where(eq(schema.session.userId, uid));
        auditLog({
          event: "admin.user.sessions_revoked",
          uid: adminUser.id,
          email: adminUser.email ?? undefined,
          ip: clientIp,
          meta: { targetUserId: uid },
        });
        return NextResponse.json({ success: true, message: "All active sessions revoked" });

      case "delete":
        await Promise.all([
          deleteAvatar(uid).catch(() => {}),
          deleteAllUserAttachments(uid).catch(() => {}),
        ]);

        await auth.api.removeUser({
          body: {
            userId: uid,
          },
          headers: req.headers,
        });
        auditLog({
          event: "admin.user.deleted",
          uid: adminUser.id,
          email: adminUser.email ?? undefined,
          ip: clientIp,
          meta: { targetUserId: uid },
        });
        return NextResponse.json({ success: true, message: "User deleted" });

      default:
        return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("[admin/users/[uid] PATCH]", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
