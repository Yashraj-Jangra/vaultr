import { db } from "@/db";
import { vaultAttachments } from "@/db/schema";
import { eq } from "drizzle-orm";
import { deleteAllUserAttachments } from "@/lib/storage";

function isNoSuchBucketError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: string; Code?: string; code?: string };
  return e.name === "NoSuchBucket" || e.Code === "NoSuchBucket" || e.code === "NoSuchBucket";
}

/**
 * Purges all encrypted S3 attachments for a user and fails fast when storage cannot
 * be cleared for existing attachments, preserving DB state/schedules for safe retry.
 */
export async function purgeUserAttachmentsOrThrow(userId: string): Promise<void> {
  const existing = await db
    .select({ id: vaultAttachments.id })
    .from(vaultAttachments)
    .where(eq(vaultAttachments.userId, userId))
    .limit(1);

  try {
    await deleteAllUserAttachments(userId);
  } catch (err) {
    if (existing.length === 0 && isNoSuchBucketError(err)) {
      return;
    }
    throw err;
  }
}
