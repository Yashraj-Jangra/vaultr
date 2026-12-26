export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { verifyUserToken } from "@/lib/auth/verifyUser";
import { db } from "@/db";
import { userProfiles, vaultAttachments, vaultItems, verification } from "@/db/schema";
import { eq, and, inArray, like, lt, sql } from "drizzle-orm";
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
      await db
        .delete(verification)
        .where(
          and(
            like(verification.identifier, `rot-items:${user.id}:%`),
            lt(verification.expiresAt, now)
          )
        );

      const ident = `rot-items:${user.id}:${payload.rotationId}:${payload.batchIndex}`;
      await db.transaction(async (tx) => {
        await tx.delete(verification).where(eq(verification.identifier, ident));
        await tx.insert(verification).values({
          id: randomUUID(),
          identifier: ident,
          value: JSON.stringify({
            batchIndex: payload.batchIndex,
            items: payload.items,
          }),
          expiresAt: new Date(Date.now() + STAGE_TTL_MS),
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
    const { items, stagedAttachmentTokens, kdfIterations, kdfSalt, rotationId } = payload;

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
    let committedItemsCount = 0;
    let attachmentsUpdated = 0;

    await db.transaction(async (tx) => {
      const now = new Date();
      // 1. Collect & consume any staged item batches for this rotationId
      const itemMap = new Map<string, string>();
      if (rotationId) {
        const stagedRows = await tx
          .delete(verification)
          .where(like(verification.identifier, `rot-items:${user.id}:${rotationId}:%`))
          .returning();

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
        parsedBatches.sort((a, b) => a.batchIndex - b.batchIndex);
        for (const batch of parsedBatches) {
          for (const it of batch.items) {
            itemMap.set(it.id, it.encryptedBlob);
          }
        }
      }

      for (const it of items) {
        itemMap.set(it.id, it.encryptedBlob);
      }

      const combinedItems = Array.from(itemMap.entries()).map(([id, encryptedBlob]) => ({
        id,
        encryptedBlob,
      }));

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

      // 3. Update all re-encrypted vault items atomically
      const commitTime = new Date();
      for (const item of combinedItems) {
        await tx
          .update(vaultItems)
          .set({ encryptedBlob: item.encryptedBlob, updatedAt: commitTime })
          .where(and(eq(vaultItems.id, item.id), eq(vaultItems.userId, user.id)));
        committedItemsCount++;
      }

      // 4. Commit KDF rotation metadata atomically in the exact same transaction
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

    if (oldS3KeysToDelete.length > 0) {
      await Promise.allSettled(oldS3KeysToDelete.map((key) => deleteAttachment(key)));
    }

    return NextResponse.json({
      success: true,
      count: committedItemsCount,
      attachmentsUpdated,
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
