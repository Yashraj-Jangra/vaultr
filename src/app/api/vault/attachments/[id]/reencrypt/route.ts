export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { verifyUserToken } from "@/lib/auth/verifyUser";
import { db } from "@/db";
import { vaultAttachments, userProfiles, verification } from "@/db/schema";
import { and, eq, like, lt, or, sql } from "drizzle-orm";
import { deleteAttachment, uploadAttachment } from "@/lib/storage";
import { parseAttachmentUpload, AttachmentUploadValidationError } from "@/lib/attachmentPayload";
import { createStagedAttachmentToken } from "@/lib/rotationStageToken";
import { randomUUID } from "crypto";

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const DEFAULT_QUOTA_BYTES = 100 * 1024 * 1024;
const STAGE_TTL_MS = 15 * 60 * 1000;
const MAX_CONCURRENT_ROTATIONS = 2;
const ROTATION_ID_RE = /^[A-Za-z0-9_-]{8,128}$/;

interface StoredStageMeta {
  stageId: string;
  rotationId: string;
  attachmentId: string;
  s3Key: string;
  expectedOldS3Key: string;
  sizeBytes: number;
}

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

    let parsed;
    try {
      parsed = await parseAttachmentUpload(req);
    } catch (parseErr) {
      if (parseErr instanceof AttachmentUploadValidationError) {
        return NextResponse.json({ error: parseErr.message }, { status: 400 });
      }
      throw parseErr;
    }
    const newSize = parsed.buffer.byteLength;
    if (newSize === 0 || !parsed.encryptedName) {
      return NextResponse.json(
        { error: "Missing rotated encrypted payload or encryptedName" },
        { status: 400 }
      );
    }

    if (newSize > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "Rotated file exceeds 25 MB limit" },
        { status: 400 }
      );
    }

    const effectiveMime = parsed.mimeType || existing.mimeType || "application/octet-stream";

    await db
      .insert(userProfiles)
      .values({ userId: user.id })
      .onConflictDoNothing({ target: userProfiles.userId });

    const isStageOnly = req.nextUrl.searchParams.get("stage") === "1";

    if (isStageOnly) {
      const rawRotId = req.nextUrl.searchParams.get("rotationId") || randomUUID();
      if (!ROTATION_ID_RE.test(rawRotId)) {
        return NextResponse.json({ error: "Invalid rotationId" }, { status: 400 });
      }
      const rotationId = rawRotId;

      // Atomically claim expired stages into durable cleanup records so concurrent commits
      // cannot consume a stage whose object deletion has started.
      const toClean = await db.transaction(async (tx) => {
        const now = new Date();
        const expiredRows = await tx
          .delete(verification)
          .where(
            and(
              like(verification.identifier, `rot-att:${user.id}:%`),
              lt(verification.expiresAt, now)
            )
          )
          .returning({ id: verification.id, value: verification.value });

        const claimedCleanups: Array<{ id: string; value: string }> = [];
        for (const row of expiredRows) {
          const cleanupId = randomUUID();
          await tx.insert(verification).values({
            id: cleanupId,
            identifier: `rot-cleanup:${user.id}:${cleanupId}`,
            value: row.value,
            expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          });
          claimedCleanups.push({ id: cleanupId, value: row.value });
        }

        const existingCleanups = await tx
          .select({ id: verification.id, value: verification.value })
          .from(verification)
          .where(like(verification.identifier, `rot-cleanup:${user.id}:%`));

        return [...claimedCleanups, ...existingCleanups];
      });

      if (toClean.length > 0) {
        await Promise.allSettled(
          toClean.map(async (r) => {
            try {
              const meta = JSON.parse(r.value) as Partial<StoredStageMeta>;
              if (meta?.s3Key && meta.s3Key.startsWith(`${user.id}/`)) {
                await deleteAttachment(meta.s3Key);
              }
              await db.delete(verification).where(eq(verification.id, r.id));
            } catch {
              // Keep record so a subsequent rotation retries deletion until S3 confirms it
            }
          })
        );
      }

      // Lock user profile and inspect active stage overhead before uploading new object
      const precheck = await db.transaction(async (tx) => {
        const [profile] = await tx
          .select({
            usedBytes: userProfiles.storageUsedBytes,
            quotaBytes: userProfiles.storageQuotaBytes,
          })
          .from(userProfiles)
          .where(eq(userProfiles.userId, user.id))
          .for("update");

        const activeStages = await tx
          .select()
          .from(verification)
          .where(like(verification.identifier, `rot-att:${user.id}:%`));

        const activeRotationIds = new Set<string>([rotationId]);
        let activeStagedBytes = 0;
        const targetIdent = `rot-att:${user.id}:${rotationId}:${existing.id}`;

        for (const row of activeStages) {
          if (row.identifier === targetIdent) continue;
          try {
            const meta = JSON.parse(row.value) as Partial<StoredStageMeta>;
            if (meta.rotationId) activeRotationIds.add(meta.rotationId);
            if (typeof meta.sizeBytes === "number" && Number.isFinite(meta.sizeBytes)) {
              activeStagedBytes += meta.sizeBytes;
            }
          } catch {
            // Ignore malformed entry
          }
        }

        const usedBytes = profile?.usedBytes ?? 0;
        const quotaBytes = profile?.quotaBytes ?? DEFAULT_QUOTA_BYTES;
        if (activeRotationIds.size > MAX_CONCURRENT_ROTATIONS) {
          return { error: "Too many concurrent pending rotations. Finish or wait before retrying.", status: 429 as const };
        }
        if (usedBytes + (newSize - existing.sizeBytes) > quotaBytes) {
          return { error: "Storage quota exceeded for rotated attachment", status: 413 as const };
        }
        // Cap total live + transient staged footprint to prevent unbounded S3 allocation (CWE-770)
        if (usedBytes + activeStagedBytes + newSize > quotaBytes * 2) {
          return { error: "Temporary rotation staging quota exceeded", status: 413 as const };
        }
        return { ok: true as const };
      });

      if ("error" in precheck) {
        return NextResponse.json({ error: precheck.error }, { status: precheck.status });
      }

      const stageId = randomUUID();
      const stagedKeyId = `${existing.id}-rot-${Date.now()}-${stageId.slice(0, 8)}`;
      const newS3Key = await uploadAttachment(
        user.id,
        existing.vaultItemId,
        stagedKeyId,
        parsed.buffer,
        effectiveMime
      );

      let supersededStagedKeys: string[] = [];
      let stageRegistered = false;
      try {
        const regResult = await db.transaction(async (tx) => {
          // Lock user_profiles before vault_attachments to match commit lock order.
          const [lockedProfile] = await tx
            .select({
              usedBytes: userProfiles.storageUsedBytes,
              quotaBytes: userProfiles.storageQuotaBytes,
            })
            .from(userProfiles)
            .where(eq(userProfiles.userId, user.id))
            .for("update");

          const [lockedAttachment] = await tx
            .select()
            .from(vaultAttachments)
            .where(and(eq(vaultAttachments.id, id), eq(vaultAttachments.userId, user.id)))
            .for("update");

          if (!lockedAttachment) {
            return { error: "Attachment not found", status: 404 as const };
          }
          if (lockedAttachment.s3Key !== existing.s3Key) {
            return {
              error: "Attachment changed during upload. Please retry rotation.",
              status: 409 as const,
            };
          }

          const targetIdent = `rot-att:${user.id}:${rotationId}:${lockedAttachment.id}`;
          const activeStages = await tx
            .select()
            .from(verification)
            .where(
              or(
                like(verification.identifier, `rot-att:${user.id}:%`),
                like(verification.identifier, `rot-cleanup:${user.id}:%`)
              )
            )
            .for("update");

          const activeRotationIds = new Set<string>([rotationId]);
          let activeStagedBytes = 0;
          const oldKeys: Array<{ s3Key: string; sizeBytes: number }> = [];

          for (const row of activeStages) {
            try {
              const meta = JSON.parse(row.value) as Partial<StoredStageMeta>;
              if (row.identifier === targetIdent) {
                if (meta.s3Key && meta.s3Key.startsWith(`${user.id}/`)) {
                  oldKeys.push({
                    s3Key: meta.s3Key,
                    sizeBytes: typeof meta.sizeBytes === "number" && Number.isFinite(meta.sizeBytes) ? meta.sizeBytes : 0,
                  });
                }
                continue;
              }
              if (meta.rotationId) activeRotationIds.add(meta.rotationId);
              if (typeof meta.sizeBytes === "number" && Number.isFinite(meta.sizeBytes)) {
                activeStagedBytes += meta.sizeBytes;
              }
            } catch {
              // Ignore malformed record
            }
          }

          const usedBytes = lockedProfile?.usedBytes ?? 0;
          const quotaBytes = lockedProfile?.quotaBytes ?? DEFAULT_QUOTA_BYTES;
          if (activeRotationIds.size > MAX_CONCURRENT_ROTATIONS) {
            return { error: "Too many concurrent pending rotations", status: 429 as const };
          }
          if (usedBytes + (newSize - lockedAttachment.sizeBytes) > quotaBytes) {
            return { error: "Storage quota exceeded for rotated attachment", status: 413 as const };
          }
          if (usedBytes + activeStagedBytes + newSize > quotaBytes * 2) {
            return { error: "Temporary rotation staging quota exceeded", status: 413 as const };
          }

          await tx.delete(verification).where(eq(verification.identifier, targetIdent));

          const supersededCleanups: Array<{ id: string; s3Key: string }> = [];
          for (const oldEntry of oldKeys) {
            const cleanupId = randomUUID();
            await tx.insert(verification).values({
              id: cleanupId,
              identifier: `rot-cleanup:${user.id}:${cleanupId}`,
              value: JSON.stringify({ s3Key: oldEntry.s3Key, sizeBytes: oldEntry.sizeBytes }),
              expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
            });
            supersededCleanups.push({ id: cleanupId, s3Key: oldEntry.s3Key });
          }

          const stageMeta: StoredStageMeta = {
            stageId,
            rotationId,
            attachmentId: lockedAttachment.id,
            s3Key: newS3Key,
            expectedOldS3Key: existing.s3Key,
            sizeBytes: newSize,
          };

          await tx.insert(verification).values({
            id: randomUUID(),
            identifier: targetIdent,
            value: JSON.stringify(stageMeta),
            expiresAt: new Date(Date.now() + STAGE_TTL_MS),
          });

          return {
            ok: true as const,
            oldKeys,
            supersededCleanups,
            expectedOldS3Key: existing.s3Key,
            attachmentId: lockedAttachment.id,
          };
        });

        if ("error" in regResult) {
          await deleteAttachment(newS3Key).catch(() => {});
          return NextResponse.json({ error: regResult.error }, { status: regResult.status });
        }

        stageRegistered = true;
        supersededStagedKeys = regResult.oldKeys.map((k) => k.s3Key);

        const stageToken = createStagedAttachmentToken({
          stageId,
          rotationId,
          attachmentId: regResult.attachmentId,
          userId: user.id,
          s3Key: newS3Key,
          expectedOldS3Key: regResult.expectedOldS3Key,
          encryptedName: parsed.encryptedName,
          mimeType: effectiveMime,
          sizeBytes: newSize,
        });

        if (regResult.supersededCleanups.length > 0) {
          await Promise.allSettled(
            regResult.supersededCleanups.map(async ({ id: cid, s3Key }) => {
              await deleteAttachment(s3Key);
              await db.delete(verification).where(eq(verification.id, cid));
            })
          );
        }

        return NextResponse.json({ stageToken, s3Key: newS3Key });
      } catch (err) {
        if (!stageRegistered) {
          await deleteAttachment(newS3Key).catch(() => {});
        }
        throw err;
      }
    }

    // Immediate non-staged replacement path: lock attachment row inside transaction before computing delta
    const stagedKeyId = `${existing.id}-rot-${Date.now()}-${randomUUID().slice(0, 8)}`;
    const newS3Key = await uploadAttachment(
      user.id,
      existing.vaultItemId,
      stagedKeyId,
      parsed.buffer,
      effectiveMime
    );

    try {
      const txResult = await db.transaction(async (tx) => {
        // Lock user_profiles before vault_attachments to match commit lock order.
        await tx
          .select({ userId: userProfiles.userId })
          .from(userProfiles)
          .where(eq(userProfiles.userId, user.id))
          .for("update");

        const [locked] = await tx
          .select()
          .from(vaultAttachments)
          .where(and(eq(vaultAttachments.id, id), eq(vaultAttachments.userId, user.id)))
          .for("update");

        if (!locked) {
          return { status: 404 as const, error: "Attachment not found" };
        }

        const lockedDelta = newSize - locked.sizeBytes;
        if (lockedDelta !== 0) {
          const [reserved] = await tx
            .update(userProfiles)
            .set({
              storageUsedBytes: sql`GREATEST(COALESCE(${userProfiles.storageUsedBytes}, 0) + ${lockedDelta}, 0)`,
            })
            .where(
              and(
                eq(userProfiles.userId, user.id),
                lockedDelta > 0
                  ? sql`COALESCE(${userProfiles.storageUsedBytes}, 0) + ${lockedDelta} <= COALESCE(${userProfiles.storageQuotaBytes}, ${DEFAULT_QUOTA_BYTES})`
                  : sql`true`
              )
            )
            .returning({ userId: userProfiles.userId });

          if (!reserved) {
            return { status: 413 as const, error: "Storage quota exceeded" };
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
          .where(and(eq(vaultAttachments.id, locked.id), eq(vaultAttachments.userId, user.id)))
          .returning();

        let oldCleanupRecordId: string | null = null;
        if (locked.s3Key && locked.s3Key !== newS3Key) {
          oldCleanupRecordId = randomUUID();
          await tx.insert(verification).values({
            id: oldCleanupRecordId,
            identifier: `rot-cleanup:${user.id}:${oldCleanupRecordId}`,
            value: JSON.stringify({ s3Key: locked.s3Key, sizeBytes: locked.sizeBytes }),
            expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          });
        }

        return { status: 200 as const, row, oldKey: locked.s3Key, oldCleanupRecordId };
      });

      if (txResult.status !== 200) {
        await deleteAttachment(newS3Key).catch(() => {});
        return NextResponse.json({ error: txResult.error }, { status: txResult.status });
      }

      if (txResult.oldKey && txResult.oldKey !== newS3Key && txResult.oldCleanupRecordId) {
        try {
          await deleteAttachment(txResult.oldKey);
          await db.delete(verification).where(eq(verification.id, txResult.oldCleanupRecordId));
        } catch {
          // Retain durable cleanup record for retry
        }
      }

      return NextResponse.json({ attachment: txResult.row });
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
