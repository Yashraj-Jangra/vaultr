import {
  ListObjectsV2Command,
  DeleteObjectCommand,
  type ListObjectsV2CommandOutput,
} from "@aws-sdk/client-s3";
import { db } from "@/db";
import { vaultAttachments } from "@/db/schema";
import { eq } from "drizzle-orm";
import { s3, ATTACHMENTS_BUCKET } from "@/lib/storage";

export class StoragePurgeError extends Error {
  constructor(cause: unknown) {
    super("Failed to purge user attachments from object storage", { cause });
    this.name = "StoragePurgeError";
  }
}

function isNoSuchBucketError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: string; Code?: string; code?: string };
  return e.name === "NoSuchBucket" || e.Code === "NoSuchBucket" || e.code === "NoSuchBucket";
}

/**
 * Paginates through all S3/MinIO objects under a user's attachments prefix (`>1000` keys safe)
 * and deletes each page, failing fast when storage cannot be cleared for existing attachments.
 */
export async function purgeUserAttachmentsOrThrow(userId: string): Promise<void> {
  const existing = await db
    .select({ id: vaultAttachments.id })
    .from(vaultAttachments)
    .where(eq(vaultAttachments.userId, userId))
    .limit(1);

  const prefix = `${userId}/`;
  let continuationToken: string | undefined = undefined;

  try {
    do {
      const listed: ListObjectsV2CommandOutput = await s3.send(
        new ListObjectsV2Command({
          Bucket: ATTACHMENTS_BUCKET,
          Prefix: prefix,
          ContinuationToken: continuationToken,
        })
      );

      const keys = (listed.Contents ?? []).map((obj) => obj.Key).filter(Boolean) as string[];
      if (keys.length > 0) {
        await Promise.all(
          keys.map((key) =>
            s3.send(new DeleteObjectCommand({ Bucket: ATTACHMENTS_BUCKET, Key: key }))
          )
        );
      }

      continuationToken = listed.IsTruncated ? listed.NextContinuationToken : undefined;
    } while (continuationToken);
  } catch (err) {
    if (existing.length === 0 && isNoSuchBucketError(err)) {
      return;
    }
    throw new StoragePurgeError(err);
  }
}
