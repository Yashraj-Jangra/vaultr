export const runtime = "nodejs";

/**
 * /api/vault/items/[id]
 *
 * PATCH  — update a vault item (including soft-delete via deletedAt, restore via deletedAt=null)
 * DELETE — hard delete a vault item + decrement stats counter
 */

import { NextRequest, NextResponse } from "next/server";
import { verifyUserToken } from "@/lib/auth/verifyUser";
import { db } from "@/db";
import { vaultItems, configStats, vaultAttachments, userProfiles } from "@/db/schema";
import { eq, and, sql, sum } from "drizzle-orm";
import { z } from "zod";
import { deleteAttachmentsByVaultItem } from "@/lib/storage";


// ── Validation schema for PATCH ───────────────────────────────────────────────
const PatchVaultItemSchema = z.object({
  name:              z.string().min(1).max(255).optional(),
  encryptedBlob:     z.string().min(1).max(1_000_000).optional(), // 1 MB max
  domain:            z.string().max(2048).nullable().optional(),
  folder:            z.string().max(100).nullable().optional(),
  template:          z.enum(["login", "card", "address", "profile", "note"]).optional(),
  favorite:          z.boolean().optional(),
  hasTotp:           z.boolean().optional(),
  tags:              z.array(z.string().max(50)).max(20).optional(),
  deletedAt:         z.string().datetime().nullable().optional(),
  updatedAt:         z.string().datetime().optional(),
  expectedUpdatedAt: z.string().datetime().optional(),
}).strict(); // reject unknown fields

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await verifyUserToken(req);
    const { id } = await params;
    const body = await req.json();

    // Validate input
    const parsed = PatchVaultItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 422 }
      );
    }
    const data = parsed.data;

    // Build update payload using camelCase (Drizzle maps to snake_case automatically)
    const updatePayload: Partial<typeof vaultItems.$inferInsert> = {};
    if (data.name          !== undefined) updatePayload.name          = data.name;
    if (data.encryptedBlob !== undefined) updatePayload.encryptedBlob = data.encryptedBlob;
    if (data.domain        !== undefined) updatePayload.domain        = data.domain;
    if (data.folder        !== undefined) updatePayload.folder        = data.folder;
    if (data.template      !== undefined) updatePayload.template      = data.template;
    if (data.favorite      !== undefined) updatePayload.favorite      = data.favorite;
    if (data.hasTotp       !== undefined) updatePayload.hasTotp       = data.hasTotp;
    if (data.tags          !== undefined) updatePayload.tags          = data.tags;
    if ("deletedAt" in data)              updatePayload.deletedAt     = data.deletedAt ? new Date(data.deletedAt) : null;

    const whereClause = data.expectedUpdatedAt
      ? and(
          eq(vaultItems.id, id),
          eq(vaultItems.userId, user.id),
          sql`date_trunc('milliseconds', ${vaultItems.updatedAt}) = date_trunc('milliseconds', ${new Date(data.expectedUpdatedAt).toISOString()}::timestamptz)`
        )
      : and(eq(vaultItems.id, id), eq(vaultItems.userId, user.id));

    const [item] = await db
      .update(vaultItems)
      .set({
        ...updatePayload,
        // Always advance updatedAt monotonically using the server clock so lagging
        // client clocks cannot hide edits from real-time stream revision checks.
        updatedAt: sql`GREATEST(NOW(), COALESCE(${vaultItems.updatedAt}, to_timestamp(0)) + interval '1 millisecond')`,
      })
      .where(whereClause)
      .returning();

    if (!item) {
      if (data.expectedUpdatedAt) {
        const [exists] = await db
          .select({ id: vaultItems.id })
          .from(vaultItems)
          .where(and(eq(vaultItems.id, id), eq(vaultItems.userId, user.id)))
          .limit(1);
        if (exists) {
          return NextResponse.json(
            { error: "Item was modified by another operation." },
            { status: 409 }
          );
        }
      }
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    return NextResponse.json(
      { item },
      { headers: { "X-Vaultr-Conditional-Write": "1" } }
    );
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("[PATCH /api/vault/items/[id]]", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await verifyUserToken(req);
    const { id } = await params;

    const hasExpectedUpdatedAt = req.nextUrl.searchParams.has("expectedUpdatedAt");
    const expectedUpdatedAtParam = req.nextUrl.searchParams.get("expectedUpdatedAt");
    let expectedUpdatedAtIso: string | null = null;
    if (hasExpectedUpdatedAt) {
      if (!expectedUpdatedAtParam || !expectedUpdatedAtParam.trim()) {
        return NextResponse.json({ error: "Invalid expectedUpdatedAt timestamp" }, { status: 400 });
      }
      const parsedExpected = new Date(expectedUpdatedAtParam);
      if (Number.isNaN(parsedExpected.getTime())) {
        return NextResponse.json({ error: "Invalid expectedUpdatedAt timestamp" }, { status: 400 });
      }
      expectedUpdatedAtIso = parsedExpected.toISOString();
    }

    if (expectedUpdatedAtIso) {
      const txResult = await db.transaction(async (tx) => {
        // Lock user_profiles before vault_items to match folder mutations and vault wipe.
        await tx
          .insert(userProfiles)
          .values({ userId: user.id })
          .onConflictDoNothing({ target: userProfiles.userId });

        await tx
          .select({ userId: userProfiles.userId })
          .from(userProfiles)
          .where(eq(userProfiles.userId, user.id))
          .for("update")
          .limit(1);

        const [locked] = await tx
          .select({ id: vaultItems.id })
          .from(vaultItems)
          .where(and(eq(vaultItems.id, id), eq(vaultItems.userId, user.id)))
          .for("update")
          .limit(1);

        if (!locked) return { status: 404 as const, totalAttachmentBytes: 0 };

        const [match] = await tx
          .select({ id: vaultItems.id })
          .from(vaultItems)
          .where(
            and(
              eq(vaultItems.id, id),
              eq(vaultItems.userId, user.id),
              sql`date_trunc('milliseconds', ${vaultItems.updatedAt}) = date_trunc('milliseconds', ${expectedUpdatedAtIso}::timestamptz)`
            )
          )
          .limit(1);

        if (!match) return { status: 409 as const, totalAttachmentBytes: 0 };

        const [attRow] = await tx
          .select({
            attCount: sql<number>`cast(count(*) as integer)`,
            total: sum(vaultAttachments.sizeBytes),
          })
          .from(vaultAttachments)
          .where(
            and(
              eq(vaultAttachments.vaultItemId, id),
              eq(vaultAttachments.userId, user.id)
            )
          );
        const attCount = Number(attRow?.attCount ?? 0);
        if (attCount > 0) {
          // Never cascade-delete an item that gained attachments after creation.
          return { status: 409 as const, totalAttachmentBytes: 0 };
        }

        await tx
          .delete(vaultItems)
          .where(and(eq(vaultItems.id, id), eq(vaultItems.userId, user.id)));

        await tx
          .insert(configStats)
          .values({ id: 1, totalEntries: 0 })
          .onConflictDoUpdate({
            target: configStats.id,
            set: { totalEntries: sql`GREATEST(${configStats.totalEntries} - 1, 0)` },
          });

        return { status: 200 as const, totalAttachmentBytes: 0 };
      });

      if (txResult.status === 404) {
        return NextResponse.json({ error: "Item not found" }, { status: 404 });
      }
      if (txResult.status === 409) {
        return NextResponse.json({ error: "Item was modified by another operation." }, { status: 409 });
      }

      if (txResult.totalAttachmentBytes > 0) {
        await deleteAttachmentsByVaultItem(user.id, id).catch(() => {});
      }

      return NextResponse.json({ ok: true });
    }

    // ── Cascade: calculate sizes and delete S3 attachments BEFORE deleting item ───
    // Must run before db.delete(vaultItems) because Postgres ON DELETE CASCADE will erase attachment rows!
    const [sizeRow] = await db
      .select({ total: sum(vaultAttachments.sizeBytes) })
      .from(vaultAttachments)
      .where(
        and(
          eq(vaultAttachments.vaultItemId, id),
          eq(vaultAttachments.userId, user.id)
        )
      );

    const totalAttachmentBytes = Number(sizeRow?.total ?? 0);

    // Delete S3 objects
    await deleteAttachmentsByVaultItem(user.id, id).catch(() => {});

    // Decrement user storage counter if there were attachments
    if (totalAttachmentBytes > 0) {
      await db
        .update(userProfiles)
        .set({
          storageUsedBytes: sql`GREATEST(${userProfiles.storageUsedBytes} - ${totalAttachmentBytes}, 0)`,
        })
        .where(eq(userProfiles.userId, user.id))
        .catch(() => {});
    }

    const deleted = await db
      .delete(vaultItems)
      .where(and(eq(vaultItems.id, id), eq(vaultItems.userId, user.id)))
      .returning({ id: vaultItems.id });

    if (deleted.length === 0)
      return NextResponse.json({ error: "Item not found" }, { status: 404 });

    // Decrement stats counter
    await db
      .insert(configStats)
      .values({ id: 1, totalEntries: 0 })
      .onConflictDoUpdate({
        target: configStats.id,
        set: { totalEntries: sql`GREATEST(${configStats.totalEntries} - 1, 0)` },
      })
      .catch(() => {});

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("[DELETE /api/vault/items/[id]]", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
