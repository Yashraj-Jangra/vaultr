export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { verifyUserToken } from "@/lib/auth/verifyUser";
import { db } from "@/db";
import { userProfiles, vaultAttachments, vaultItems } from "@/db/schema";
import { eq, and, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { verifyStagedAttachmentToken, type StagedAttachmentClaim } from "@/lib/rotationStageToken";
import { deleteAttachment } from "@/lib/storage";

const DEFAULT_QUOTA_BYTES = 100 * 1024 * 1024;

// ── Validation ────────────────────────────────────────────────────────────────
const ReencryptItemSchema = z.object({
  id:            z.string().uuid("Each item must have a valid UUID id"),
  encryptedBlob: z.string().min(1).max(1_000_000), // 1 MB max per item
});

const ReencryptBodySchema = z
  .object({
    items: z
      .array(ReencryptItemSchema)
      .max(5000, "Maximum 5000 items per re-encrypt call")
      .default([]),
    stagedAttachmentTokens: z.array(z.string().min(1)).max(1000).optional(),
    kdfIterations: z.number().int().min(10_000).max(5_000_000).optional(),
    kdfSalt: z.string().min(1).max(256).nullable().optional(),
  })
  .refine(
    (d) =>
      d.items.length > 0 ||
      (d.stagedAttachmentTokens && d.stagedAttachmentTokens.length > 0) ||
      d.kdfIterations !== undefined,
    { message: "At least one item, staged attachment, or KDF update is required" }
  );

// Batch size to avoid mega-transactions locking the DB
const BATCH_SIZE = 500;

export async function POST(req: NextRequest) {
  try {
    const user = await verifyUserToken(req);
    const body = await req.json();

    // Validate input shape and limits
    const parsed = ReencryptBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    const { items, stagedAttachmentTokens, kdfIterations, kdfSalt } = parsed.data;

    // Verify all staged attachment claims up front before modifying anything
    const verifiedClaims: StagedAttachmentClaim[] = [];
    if (stagedAttachmentTokens && stagedAttachmentTokens.length > 0) {
      for (const token of stagedAttachmentTokens) {
        const claim = verifyStagedAttachmentToken(token, user.id);
        if (!claim) {
          return NextResponse.json(
            { error: "Invalid or expired staged attachment token" },
            { status: 400 }
          );
        }
        verifiedClaims.push(claim);
      }
    }

    const oldS3KeysToDelete: string[] = [];
    let attachmentsUpdated = 0;

    async function applyAttachmentAndKdfUpdates(
      tx: Parameters<Parameters<typeof db.transaction>[0]>[0]
    ) {
      if (verifiedClaims.length > 0) {
        const attIds = verifiedClaims.map((c) => c.attachmentId);
        const existingRows = await tx
          .select()
          .from(vaultAttachments)
          .where(and(eq(vaultAttachments.userId, user.id), inArray(vaultAttachments.id, attIds)));

        const existingById = new Map(existingRows.map((r) => [r.id, r]));
        let totalDelta = 0;
        for (const claim of verifiedClaims) {
          const current = existingById.get(claim.attachmentId);
          if (!current) {
            throw new Error(`Attachment ${claim.attachmentId} not found`);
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
            throw new Error("Storage quota exceeded during attachment rotation");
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

      if (kdfIterations !== undefined || kdfSalt !== undefined) {
        const now = new Date();
        await tx
          .insert(userProfiles)
          .values({
            userId: user.id,
            lastPasswordChangedAt: now,
            ...(kdfIterations !== undefined && { kdfIterations }),
            ...(kdfSalt !== undefined && { kdfSalt }),
          })
          .onConflictDoUpdate({
            target: userProfiles.userId,
            set: {
              lastPasswordChangedAt: now,
              ...(kdfIterations !== undefined && { kdfIterations }),
              ...(kdfSalt !== undefined && { kdfSalt }),
            },
          });
      }
    }

    // Process item batches + final atomic attachment/KDF commit
    if (items.length <= BATCH_SIZE) {
      await db.transaction(async (tx) => {
        for (const item of items) {
          await tx
            .update(vaultItems)
            .set({ encryptedBlob: item.encryptedBlob, updatedAt: new Date() })
            .where(and(eq(vaultItems.id, item.id), eq(vaultItems.userId, user.id)));
        }
        await applyAttachmentAndKdfUpdates(tx);
      });
    } else {
      for (let i = 0; i < items.length; i += BATCH_SIZE) {
        const batch = items.slice(i, i + BATCH_SIZE);
        const isLast = i + BATCH_SIZE >= items.length;
        await db.transaction(async (tx) => {
          for (const item of batch) {
            await tx
              .update(vaultItems)
              .set({ encryptedBlob: item.encryptedBlob, updatedAt: new Date() })
              .where(and(eq(vaultItems.id, item.id), eq(vaultItems.userId, user.id)));
          }
          if (isLast) {
            await applyAttachmentAndKdfUpdates(tx);
          }
        });
      }
    }

    if (oldS3KeysToDelete.length > 0) {
      await Promise.allSettled(oldS3KeysToDelete.map((key) => deleteAttachment(key)));
    }

    return NextResponse.json({ success: true, count: items.length, attachmentsUpdated });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("[POST /api/vault/items/reencrypt]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal Server Error" },
      { status: 500 }
    );
  }
}
