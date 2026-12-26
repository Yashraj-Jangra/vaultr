export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { verifyUserToken } from "@/lib/auth/verifyUser";
import { db } from "@/db";
import { vaultAttachments, userProfiles, verification } from "@/db/schema";
import { and, eq, like, lt, sql } from "drizzle-orm";
import { deleteAttachment, uploadAttachment } from "@/lib/storage";
import { parseAttachmentUpload } from "@/lib/attachmentPayload";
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

      // Prune expired rotation stage rows + abandoned S3 objects first
      const now = new Date();
      const expiredRows = await db
        .delete(verification)
        .where(
          and(
            like(verification.identifier, `rot-att:${user.id}:%`),
            lt(verification.expiresAt, now)
          )
        )
        .returning({ value: verification.value });

      if (expiredRows.length > 0) {
        await Promise.allSettled(
          expiredRows.map(async (r) => {
            try {
              const meta = JSON.parse(r.value) as Partial<StoredStageMeta>;
              if (meta?.s3Key && meta.s3Key.startsWith(`${user.id}/`)) {
                await deleteAttachment(meta.s3Key);
              }
            } catch {
              // Ignore malformed expired record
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
          const [lockedAttachment] = await tx
            .select()
            .from(vaultAttachments)
            .where(and(eq(vaultAttachments.id, id), eq(vaultAttachments.userId, user.id)))
            .for("update");

          if (!lockedAttachment) {
            return { error: "Attachment not found", status: 404 as const };
          }

          const [lockedProfile] = await tx
            .select({
              usedBytes: userProfiles.storageUsedBytes,
              quotaBytes: userProfiles.storageQuotaBytes,
            })
            .from(userProfiles)
            .where(eq(userProfiles.userId, user.id))
            .for("update");

          const targetIdent = `rot-att:${user.id}:${rotationId}:${lockedAttachment.id}`;
          const activeStages = await tx
            .select()
            .from(verification)
            .where(like(verification.identifier, `rot-att:${user.id}:%`))
            .for("update");

          const activeRotationIds = new Set<string>([rotationId]);
          let activeStagedBytes = 0;
          const oldKeys: string[] = [];

          for (const row of activeStages) {
            try {
              const meta = JSON.parse(row.value) as Partial<StoredStageMeta>;
              if (row.identifier === targetIdent) {
                if (meta.s3Key && meta.s3Key.startsWith(`${user.id}/`)) {
                  oldKeys.push(meta.s3Key);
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

          const stageMeta: StoredStageMeta = {
            stageId,
            rotationId,
            attachmentId: lockedAttachment.id,
            s3Key: newS3Key,
            expectedOldS3Key: lockedAttachment.s3Key,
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
            expectedOldS3Key: lockedAttachment.s3Key,
            attachmentId: lockedAttachment.id,
          };
        });

        if ("error" in regResult) {
          await deleteAttachment(newS3Key).catch(() => {});
          return NextResponse.json({ error: regResult.error }, { status: regResult.status });
        }

        stageRegistered = true;
        supersededStagedKeys = regResult.oldKeys;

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

        if (supersededStagedKeys.length > 0) {
          await Promise.allSettled(supersededStagedKeys.map((k) => deleteAttachment(k)));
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

        return { status: 200 as const, row, oldKey: locked.s3Key };
      });

      if (txResult.status !== 200) {
        await deleteAttachment(newS3Key).catch(() => {});
        return NextResponse.json({ error: txResult.error }, { status: txResult.status });
      }

      if (txResult.oldKey && txResult.oldKey !== newS3Key) {
        await deleteAttachment(txResult.oldKey).catch(() => {});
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
