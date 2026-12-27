import {
  ListObjectsV2Command,
  DeleteObjectCommand,
  type ListObjectsV2CommandOutput,
} from "@aws-sdk/client-s3";
import { db } from "@/db";
import { vaultAttachments, userProfiles, user } from "@/db/schema";
import { eq } from "drizzle-orm";
import { s3, ATTACHMENTS_BUCKET, AVATAR_BUCKET } from "@/lib/storage";

export class StoragePurgeError extends Error {
  constructor(cause: unknown) {
    super("Failed to purge user objects from object storage", { cause });
    this.name = "StoragePurgeError";
  }
}

function isMissingStorageError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: string; Code?: string; code?: string };
  const code = e.name || e.Code || e.code || "";
  return code === "NoSuchBucket" || code === "NoSuchKey";
}

async function purgeBucketPrefixOrThrow(
  bucket: string,
  prefix: string,
  hasExpectedObjects: boolean
): Promise<void> {
  let continuationToken: string | undefined = undefined;

  try {
    do {
      const listed: ListObjectsV2CommandOutput = await s3.send(
        new ListObjectsV2Command({
          Bucket: bucket,
          Prefix: prefix,
          ContinuationToken: continuationToken,
        })
      );

      const keys = (listed.Contents ?? []).map((obj) => obj.Key).filter(Boolean) as string[];
      if (keys.length > 0) {
        await Promise.all(
          keys.map((key) =>
            s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
          )
        );
      }

      continuationToken = listed.IsTruncated ? listed.NextContinuationToken : undefined;
    } while (continuationToken);
  } catch (err) {
    if (!hasExpectedObjects && isMissingStorageError(err)) {
      return;
    }
    throw new StoragePurgeError(err);
  }
}

type DbSelectExecutor = Pick<typeof db, "select">;

/**
 * Paginates through all S3/MinIO objects under a user's attachments prefix (`>1000` keys safe)
 * and deletes each page, failing fast when storage cannot be cleared for existing attachments.
 */
export async function purgeUserAttachmentsOrThrow(
  userId: string,
  executor: DbSelectExecutor = db
): Promise<void> {
  const existing = await executor
    .select({ id: vaultAttachments.id })
    .from(vaultAttachments)
    .where(eq(vaultAttachments.userId, userId))
    .limit(1);

  await purgeBucketPrefixOrThrow(ATTACHMENTS_BUCKET, `${userId}/`, existing.length > 0);
}

/**
 * Paginates through a user's hosted avatar objects and fails fast on storage errors when
 * an app-proxied avatar exists so account deletion never leaves orphaned user avatars in MinIO.
 */
export async function purgeUserAvatarOrThrow(
  userId: string,
  executor: DbSelectExecutor = db
): Promise<void> {
  const [profile] = await executor
    .select({ avatarUrl: userProfiles.avatarUrl })
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId))
    .limit(1);
  const [authUser] = await executor
    .select({ image: user.image })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);

  const hasHostedAvatar = Boolean(
    profile?.avatarUrl?.includes("/api/avatars/") || authUser?.image?.includes("/api/avatars/")
  );

  await purgeBucketPrefixOrThrow(AVATAR_BUCKET, `${userId}/`, hasHostedAvatar);
}
