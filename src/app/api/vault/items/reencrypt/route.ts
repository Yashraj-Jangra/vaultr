export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { verifyUserToken } from "@/lib/auth/verifyUser";
import { db } from "@/db";
import { userProfiles, vaultAttachments, vaultItems, verification } from "@/db/schema";
import { eq, and, inArray, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { randomUUID } from "crypto";
import { verifyStagedAttachmentToken, type StagedAttachmentClaim } from "@/lib/rotationStageToken";
import { deleteAttachment } from "@/lib/storage";

const DEFAULT_QUOTA_BYTES = 100 * 1024 * 1024;
const ROTATION_ID_RE = /^[A-Za-z0-9_-]{8,128}$/;
const STAGE_TTL_MS = 15 * 60 * 1000;
const MAX_STAGED_ATTACHMENTS = 50_000;

class RotationHttpError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
  }
}

const ReencryptItemSchema = z.object({
  id: z.string().uuid("Each item must have a valid UUID id"),
  encryptedBlob: z.string().min(1).max(1_000_000),
});

const StageItemsBodySchema = z.object({
  action: z.literal("stage_items"),
  rotationId: z.string().regex(ROTATION_ID_RE, "Invalid rotationId"),
  batchIndex: z.number().int().min(0).max(2000),
  totalBatches: z.number().int().min(1).max(2001).optional(),
  items: z.array(ReencryptItemSchema).min(1).max(250),
});

const CommitBodySchema = z
  .object({
    action: z.literal("commit").optional(),
    rotationId: z.string().regex(ROTATION_ID_RE).optional(),
    items: z
      .array(ReencryptItemSchema)
      .max(5000, "Maximum 5000 items per commit call")
      .default([]),
    expectedBatches: z.number().int().min(0).max(2001).optional(),
    expectedItemCount: z.number().int().min(0).max(500_000).optional(),
    stagedAttachmentTokens: z.array(z.string().min(1)).max(MAX_STAGED_ATTACHMENTS).optional(),
    kdfIterations: z.number().int().min(10_000).max(5_000_000).optional(),
    kdfSalt: z.string().min(1).max(256).nullable().optional(),
  })
  .refine(
    (d) =>
      Boolean(d.rotationId) ||
      d.items.length > 0 ||
      (d.stagedAttachmentTokens && d.stagedAttachmentTokens.length > 0) ||
      d.kdfIterations !== undefined,
    { message: "At least one item, staged batch, staged attachment, or KDF update is required" }
  );

const ReencryptRequestSchema = z.union([StageItemsBodySchema, CommitBodySchema]);

interface StoredStageMeta {
  stageId: string;
  rotationId: string;
  attachmentId: string;
  s3Key: string;
  expectedOldS3Key: string;
  sizeBytes: number;
}

export async function POST(req: NextRequest) {
  try {
    const user = await verifyUserToken(req);
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
    }

    const parsed = ReencryptRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const payload = parsed.data;

    // ── Path A: Stage a chunk of encrypted item blobs without touching live rows ──
    if (payload.action === "stage_items") {
      const now = new Date();
      const ident = `rot-items:${user.id}:${payload.rotationId}:${payload.batchIndex}`;
      const manifestIdent = `rot-manifest:${user.id}:${payload.rotationId}`;
      const expiresAt = new Date(Date.now() + STAGE_TTL_MS);

      await db.transaction(async (tx) => {
        // Check whether any existing batch or manifest for this rotationId already expired
        const existingThisRotation = await tx
          .select({ identifier: verification.identifier, expiresAt: verification.expiresAt, value: verification.value })
          .from(verification)
          .where(
            inArray(verification.identifier, [manifestIdent])
          );
        const rotationPrefix = `rot-items:${user.id}:${payload.rotationId}:`;
        const userItemsPrefix = `rot-items:${user.id}:`;
        const userManifestPrefix = `rot-manifest:${user.id}:`;
        const expiredRotationBatches = await tx
          .select({ identifier: verification.identifier })
          .from(verification)
          .where(
            and(
              sql<boolean>`starts_with(${verification.identifier}, ${rotationPrefix})`,
              lt(verification.expiresAt, now)
            )
          )
          .limit(1);

        const manifestRow = existingThisRotation[0];
        if ((manifestRow && manifestRow.expiresAt < now) || expiredRotationBatches.length > 0) {
          await tx
            .delete(verification)
            .where(sql<boolean>`starts_with(${verification.identifier}, ${rotationPrefix})`);
          await tx.delete(verification).where(eq(verification.identifier, manifestIdent));
          throw new RotationHttpError(409, "Staged rotation expired; please restart rotation.");
        }

        // Prune unrelated expired item/manifest records cleanly
        await tx
          .delete(verification)
          .where(and(sql<boolean>`starts_with(${verification.identifier}, ${userItemsPrefix})`, lt(verification.expiresAt, now)));
        await tx
          .delete(verification)
          .where(and(sql<boolean>`starts_with(${verification.identifier}, ${userManifestPrefix})`, lt(verification.expiresAt, now)));

        if (payload.totalBatches !== undefined) {
          if (manifestRow) {
            const parsedManifest = JSON.parse(manifestRow.value) as { totalBatches?: number };
            if (parsedManifest.totalBatches !== payload.totalBatches) {
              throw new RotationHttpError(409, "Mismatched batch manifest for rotation.");
            }
          } else {
            if (payload.batchIndex > 0) {
              throw new RotationHttpError(409, "Missing or expired initial rotation manifest; please restart rotation.");
            }
            await tx.insert(verification).values({
              id: randomUUID(),
              identifier: manifestIdent,
              value: JSON.stringify({ totalBatches: payload.totalBatches }),
              expiresAt,
            });
          }
        }

        await tx.delete(verification).where(eq(verification.identifier, ident));
        await tx.insert(verification).values({
          id: randomUUID(),
          identifier: ident,
          value: JSON.stringify({
            batchIndex: payload.batchIndex,
            items: payload.items,
          }),
          expiresAt,
        });
      });

      return NextResponse.json({
        success: true,
        staged: payload.items.length,
        rotationId: payload.rotationId,
        batchIndex: payload.batchIndex,
      });
    }

    // ── Path B: Single atomic commit across all staged items, attachments, and KDF ──
    const { items, stagedAttachmentTokens, kdfIterations, kdfSalt, rotationId, expectedBatches, expectedItemCount } = payload;

    const verifiedClaims: StagedAttachmentClaim[] = [];
    const seenAttachmentIds = new Set<string>();
    if (stagedAttachmentTokens && stagedAttachmentTokens.length > 0) {
      for (const token of stagedAttachmentTokens) {
        const claim = verifyStagedAttachmentToken(token, user.id);
        if (!claim) {
          return NextResponse.json(
            { error: "Invalid or expired staged attachment token" },
            { status: 400 }
          );
        }
        if (rotationId && claim.rotationId !== rotationId) {
          return NextResponse.json(
            { error: "Staged attachment token does not match rotationId" },
            { status: 400 }
          );
        }
        if (seenAttachmentIds.has(claim.attachmentId)) {
          return NextResponse.json(
            { error: `Duplicate staged token for attachment ${claim.attachmentId}` },
            { status: 400 }
          );
        }
        seenAttachmentIds.add(claim.attachmentId);
        verifiedClaims.push(claim);
      }
    }

    const oldS3KeysToDelete: string[] = [];
    const oldCleanupRecords: Array<{ id: string; s3Key: string }> = [];
    let committedItemsCount = 0;
    let attachmentsUpdated = 0;
    const commitTime = new Date();

    await db.transaction(async (tx) => {
      // Lock user_profiles first so concurrent folder/item/attachment mutations share one lock order.
      if (kdfIterations !== undefined || kdfSalt !== undefined || verifiedClaims.length > 0) {
        await tx
          .insert(userProfiles)
          .values({ userId: user.id })
          .onConflictDoNothing({ target: userProfiles.userId });

        await tx
          .select({ userId: userProfiles.userId })
          .from(userProfiles)
          .where(eq(userProfiles.userId, user.id))
          .for("update");
      }
      // Capture current timestamp after waiting for locks so expiry checks stay accurate.
      const now = new Date();

      // 1. Collect & consume any staged item batches + manifest for this rotationId
      const itemMap = new Map<string, string>();
      if (rotationId) {
        const manifestIdent = `rot-manifest:${user.id}:${rotationId}`;
        const rotationPrefix = `rot-items:${user.id}:${rotationId}:`;
        const [manifestRows, stagedRows] = await Promise.all([
          tx.delete(verification).where(eq(verification.identifier, manifestIdent)).returning(),
          tx.delete(verification).where(sql<boolean>`starts_with(${verification.identifier}, ${rotationPrefix})`).returning(),
        ]);

        let manifestTotalBatches: number | null = null;
        if (manifestRows.length > 0) {
          if (manifestRows[0].expiresAt < now) {
            throw new RotationHttpError(409, "Staged rotation manifest expired; please retry.");
          }
          const manifestData = JSON.parse(manifestRows[0].value) as { totalBatches?: number };
          manifestTotalBatches = typeof manifestData.totalBatches === "number" ? manifestData.totalBatches : null;
        }

        const parsedBatches: Array<{ batchIndex: number; items: Array<{ id: string; encryptedBlob: string }> }> = [];
        for (const row of stagedRows) {
          if (row.expiresAt < now) {
            throw new RotationHttpError(409, "Staged rotation item batch expired; please retry.");
          }
          const batchData = JSON.parse(row.value) as {
            batchIndex: number;
            items: Array<{ id: string; encryptedBlob: string }>;
          };
          parsedBatches.push(batchData);
        }

        const requiredBatches = expectedBatches ?? manifestTotalBatches;
        if (requiredBatches !== null && requiredBatches > 0) {
          if (manifestTotalBatches !== null && expectedBatches !== undefined && manifestTotalBatches !== expectedBatches) {
            throw new RotationHttpError(409, "Staged rotation manifest mismatch; rotation aborted.");
          }
          const seenBatchIndices = new Set(parsedBatches.map((b) => b.batchIndex));
          for (let b = 0; b < requiredBatches; b++) {
            if (!seenBatchIndices.has(b)) {
              throw new RotationHttpError(409, `Incomplete staged rotation: missing item batch ${b}; rotation aborted.`);
            }
          }
          if (parsedBatches.length !== requiredBatches) {
            throw new RotationHttpError(409, "Unexpected staged item batch count; rotation aborted.");
          }
        } else if (parsedBatches.length > 0 && manifestTotalBatches === null) {
          throw new RotationHttpError(409, "Missing or expired rotation manifest; please retry.");
        }

        parsedBatches.sort((a, b) => a.batchIndex - b.batchIndex);
        for (const batch of parsedBatches) {
          for (const it of batch.items) {
            itemMap.set(it.id, it.encryptedBlob);
          }
        }
      } else if (expectedBatches !== undefined && expectedBatches > 0) {
        throw new RotationHttpError(409, "Missing rotationId for staged batches.");
      }

      for (const it of items) {
        itemMap.set(it.id, it.encryptedBlob);
      }

      const combinedItems = Array.from(itemMap.entries()).map(([id, encryptedBlob]) => ({
        id,
        encryptedBlob,
      }));

      if (expectedItemCount !== undefined && combinedItems.length !== expectedItemCount) {
        throw new RotationHttpError(409, "Incomplete rotation item set; rotation aborted without changes.");
      }

      // 2. Consume & validate staged attachment claims against locked attachment rows
      if (verifiedClaims.length > 0) {
        const attIds = verifiedClaims.map((c) => c.attachmentId);
        const stageIdents = verifiedClaims.map(
          (c) => `rot-att:${user.id}:${c.rotationId}:${c.attachmentId}`
        );

        const existingRows = await tx
          .select()
          .from(vaultAttachments)
          .where(and(eq(vaultAttachments.userId, user.id), inArray(vaultAttachments.id, attIds)))
          .for("update");

        const consumedStages = await tx
          .delete(verification)
          .where(inArray(verification.identifier, stageIdents))
          .returning();

        const existingById = new Map(existingRows.map((r) => [r.id, r]));
        const stageByIdent = new Map(consumedStages.map((s) => [s.identifier, s]));

        let totalDelta = 0;
        for (const claim of verifiedClaims) {
          const current = existingById.get(claim.attachmentId);
          if (!current) {
            throw new RotationHttpError(404, `Attachment ${claim.attachmentId} not found`);
          }
          const ident = `rot-att:${user.id}:${claim.rotationId}:${claim.attachmentId}`;
          const consumedRow = stageByIdent.get(ident);
          if (!consumedRow || consumedRow.expiresAt < now) {
            throw new RotationHttpError(
              409,
              `Staged claim for attachment ${claim.attachmentId} was already consumed or expired`
            );
          }
          const stageMeta = JSON.parse(consumedRow.value) as StoredStageMeta;
          if (
            stageMeta.stageId !== claim.stageId ||
            stageMeta.s3Key !== claim.s3Key ||
            stageMeta.expectedOldS3Key !== current.s3Key ||
            claim.expectedOldS3Key !== current.s3Key
          ) {
            throw new RotationHttpError(
              409,
              `Staged claim for attachment ${claim.attachmentId} is stale and no longer matches current version`
            );
          }

          totalDelta += claim.sizeBytes - current.sizeBytes;
          if (current.s3Key !== claim.s3Key) {
            oldS3KeysToDelete.push(current.s3Key);
          }
        }

        if (totalDelta !== 0) {
          await tx
            .insert(userProfiles)
            .values({ userId: user.id })
            .onConflictDoNothing({ target: userProfiles.userId });

          const [reserved] = await tx
            .update(userProfiles)
            .set({
              storageUsedBytes: sql`GREATEST(COALESCE(${userProfiles.storageUsedBytes}, 0) + ${totalDelta}, 0)`,
            })
            .where(
              and(
                eq(userProfiles.userId, user.id),
                totalDelta > 0
                  ? sql`COALESCE(${userProfiles.storageUsedBytes}, 0) + ${totalDelta} <= COALESCE(${userProfiles.storageQuotaBytes}, ${DEFAULT_QUOTA_BYTES})`
                  : sql`true`
              )
            )
            .returning({ userId: userProfiles.userId });

          if (!reserved) {
            throw new RotationHttpError(413, "Storage quota exceeded during attachment rotation");
          }
        }

        for (const claim of verifiedClaims) {
          await tx
            .update(vaultAttachments)
            .set({
              encryptedName: claim.encryptedName,
              mimeType: claim.mimeType,
              sizeBytes: claim.sizeBytes,
              s3Key: claim.s3Key,
            })
            .where(and(eq(vaultAttachments.id, claim.attachmentId), eq(vaultAttachments.userId, user.id)));
          attachmentsUpdated++;
        }
      }

      // 3. Reconcile live vault membership when rotating KDF metadata so a settings-only
      // commit on a nonempty vault or a snapshot missing newly added items/attachments is rejected.
      if (kdfIterations !== undefined || kdfSalt !== undefined) {
        const liveItemRows = await tx
          .select({ id: vaultItems.id })
          .from(vaultItems)
          .where(eq(vaultItems.userId, user.id));
        const submittedItemIds = new Set(combinedItems.map((it) => it.id));
        const missingItems = liveItemRows.filter((row) => !submittedItemIds.has(row.id));
        if (missingItems.length > 0) {
          throw new RotationHttpError(
            409,
            "Vault items changed during rotation; please retry with the latest snapshot."
          );
        }

        const liveAttachmentRows = await tx
          .select({ id: vaultAttachments.id })
          .from(vaultAttachments)
          .where(eq(vaultAttachments.userId, user.id));
        const claimedAttachmentIds = new Set(verifiedClaims.map((c) => c.attachmentId));
        const missingAttachments = liveAttachmentRows.filter((row) => !claimedAttachmentIds.has(row.id));
        if (missingAttachments.length > 0) {
          throw new RotationHttpError(
            409,
            "Vault attachments changed during rotation; please retry with the latest snapshot."
          );
        }
      }

      // 4. Update all re-encrypted vault items atomically
      for (const item of combinedItems) {
        await tx
          .update(vaultItems)
          .set({
            encryptedBlob: item.encryptedBlob,
            updatedAt: sql`GREATEST(NOW(), COALESCE(${vaultItems.updatedAt}, to_timestamp(0)) + interval '1 millisecond')`,
          })
          .where(and(eq(vaultItems.id, item.id), eq(vaultItems.userId, user.id)));
        committedItemsCount++;
      }

      // 5. Record durable pending S3 deletions before committing pointer switches
      for (const oldKey of oldS3KeysToDelete) {
        const cleanupId = randomUUID();
        await tx.insert(verification).values({
          id: cleanupId,
          identifier: `rot-cleanup:${user.id}:${cleanupId}`,
          value: JSON.stringify({ s3Key: oldKey, sizeBytes: 0 }),
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        });
        oldCleanupRecords.push({ id: cleanupId, s3Key: oldKey });
      }

      // 6. Commit KDF rotation metadata atomically in the exact same transaction
      if (kdfIterations !== undefined || kdfSalt !== undefined) {
        await tx
          .insert(userProfiles)
          .values({
            userId: user.id,
            lastPasswordChangedAt: commitTime,
            ...(kdfIterations !== undefined && { kdfIterations }),
            ...(kdfSalt !== undefined && { kdfSalt }),
          })
          .onConflictDoUpdate({
            target: userProfiles.userId,
            set: {
              lastPasswordChangedAt: commitTime,
              ...(kdfIterations !== undefined && { kdfIterations }),
              ...(kdfSalt !== undefined && { kdfSalt }),
            },
          });
      }
    });

    if (oldCleanupRecords.length > 0) {
      await Promise.allSettled(
        oldCleanupRecords.map(async ({ id: cid, s3Key }) => {
          await deleteAttachment(s3Key);
          await db.delete(verification).where(eq(verification.id, cid));
        })
      );
    }

    return NextResponse.json({
      success: true,
      count: committedItemsCount,
      attachmentsUpdated,
      lastPasswordChangedAt: commitTime.toISOString(),
    });
  } catch (err) {
    if (err instanceof Response) return err;
    if (err instanceof RotationHttpError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[POST /api/vault/items/reencrypt]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal Server Error" },
      { status: 500 }
    );
  }
}
