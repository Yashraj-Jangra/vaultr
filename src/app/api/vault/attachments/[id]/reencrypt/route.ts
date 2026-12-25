export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { verifyUserToken } from "@/lib/auth/verifyUser";
import { db } from "@/db";
import { vaultAttachments, userProfiles } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { deleteAttachment, uploadAttachment } from "@/lib/storage";
import { parseAttachmentUpload } from "@/lib/attachmentPayload";
import { createStagedAttachmentToken } from "@/lib/rotationStageToken";
import { randomUUID } from "crypto";

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const DEFAULT_QUOTA_BYTES = 100 * 1024 * 1024;

/**
 * POST /api/vault/attachments/[id]/reencrypt
 * Re-encrypts an existing attachment in-place (or stages it via `?stage=1` for atomic rotation).
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await verifyUserToken(req);
    const { id } = await params;

    const [existing] = await db
      .select()
      .from(vaultAttachments)
      .where(and(eq(vaultAttachments.id, id), eq(vaultAttachments.userId, user.id)))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
    }

    const parsed = await parseAttachmentUpload(req);
    const newSize = parsed.buffer.byteLength;
    if (newSize === 0 || !parsed.encryptedName) {
      return NextResponse.json(
        { error: "Missing rotated encrypted payload or encryptedName" },
        { status: 400 }
      );
    }

    if (newSize > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: `Rotated file exceeds 25 MB limit` },
        { status: 400 }
      );
    }

    const sizeDelta = newSize - existing.sizeBytes;
    const effectiveMime = parsed.mimeType || existing.mimeType || "application/octet-stream";

    await db
      .insert(userProfiles)
      .values({ userId: user.id })
      .onConflictDoNothing({ target: userProfiles.userId });

    const [profile] = await db
      .select({
        usedBytes: userProfiles.storageUsedBytes,
        quotaBytes: userProfiles.storageQuotaBytes,
      })
      .from(userProfiles)
      .where(eq(userProfiles.userId, user.id))
      .limit(1);

    const usedBytes = profile?.usedBytes ?? 0;
    const quotaBytes = profile?.quotaBytes ?? DEFAULT_QUOTA_BYTES;
    if (usedBytes + sizeDelta > quotaBytes) {
      return NextResponse.json({ error: "Storage quota exceeded for rotated attachment" }, { status: 413 });
    }

    const stagedKeyId = `${existing.id}-rot-${Date.now()}-${randomUUID().slice(0, 8)}`;
    const newS3Key = await uploadAttachment(
      user.id,
      existing.vaultItemId,
      stagedKeyId,
      parsed.buffer,
      effectiveMime
    );

    const isStageOnly = req.nextUrl.searchParams.get("stage") === "1";
    if (isStageOnly) {
      const stageToken = createStagedAttachmentToken({
        attachmentId: existing.id,
        userId: user.id,
        s3Key: newS3Key,
        encryptedName: parsed.encryptedName,
        mimeType: effectiveMime,
        sizeBytes: newSize,
      });
      return NextResponse.json({ stageToken, s3Key: newS3Key });
    }

    try {
      const updated = await db.transaction(async (tx) => {
        if (sizeDelta !== 0) {
          const [reserved] = await tx
            .update(userProfiles)
            .set({
              storageUsedBytes: sql`GREATEST(COALESCE(${userProfiles.storageUsedBytes}, 0) + ${sizeDelta}, 0)`,
            })
            .where(
              and(
                eq(userProfiles.userId, user.id),
                sizeDelta > 0
                  ? sql`COALESCE(${userProfiles.storageUsedBytes}, 0) + ${sizeDelta} <= COALESCE(${userProfiles.storageQuotaBytes}, ${DEFAULT_QUOTA_BYTES})`
                  : sql`true`
              )
            )
            .returning({ userId: userProfiles.userId });

          if (!reserved) {
            return null;
          }
        }

        const [row] = await tx
          .update(vaultAttachments)
          .set({
            encryptedName: parsed.encryptedName!,
            mimeType: effectiveMime,
            sizeBytes: newSize,
            s3Key: newS3Key,
          })
          .where(and(eq(vaultAttachments.id, existing.id), eq(vaultAttachments.userId, user.id)))
          .returning();

        return row;
      });

      if (!updated) {
        await deleteAttachment(newS3Key).catch(() => {});
        return NextResponse.json({ error: "Storage quota exceeded" }, { status: 413 });
      }

      if (existing.s3Key !== newS3Key) {
        await deleteAttachment(existing.s3Key).catch(() => {});
      }

      return NextResponse.json({ attachment: updated });
    } catch (txErr) {
      await deleteAttachment(newS3Key).catch(() => {});
      throw txErr;
    }
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("[POST /api/vault/attachments/[id]/reencrypt]", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
