/**
 * src/lib/storage.ts
 *
 * MinIO S3-compatible file storage client.
 * Replaces: Local Storage
 *
 * This file is SERVER-ONLY. Never import in client components.
 *
 * MinIO runs in Docker (see docker-compose.yml).
 * Data stored in named volume vaultr_miniodata — persists across container restarts.
 */

import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  CreateBucketCommand,
  HeadBucketCommand,
  PutBucketPolicyCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/**
 * Ensure a bucket exists in S3/MinIO. If it does not, create it.
 * If isPublic is true, set bucket policy to allow public reads.
 */
async function ensureBucketExists(bucket: string, isPublic = false): Promise<void> {
  let bucketReady = false;
  try {
    await s3.send(new HeadBucketCommand({ Bucket: bucket }));
    bucketReady = true; // already exists
  } catch (err: unknown) {
    // NotFound error or 404 status indicates bucket does not exist
    const error = err as { name?: string; $metadata?: { httpStatusCode?: number } };
    if (error.name === "NotFound" || error.$metadata?.httpStatusCode === 404) {
      try {
        await s3.send(new CreateBucketCommand({ Bucket: bucket }));
        console.log(`[Storage] Created bucket: "${bucket}"`);
        bucketReady = true;
      } catch (createErr) {
        console.error(`[Storage] Failed to automatically create bucket "${bucket}":`, createErr);
      }
    }
  }

  // Always (re)apply the public-read policy for public buckets.
  // This ensures existing buckets that were created before the policy was added
  // also get the correct permissions on container startup.
  if (isPublic && bucketReady) {
    try {
      const policy = {
        Version: "2012-10-17",
        Statement: [
          {
            Sid: "PublicRead",
            Effect: "Allow",
            Principal: "*",
            Action: ["s3:GetObject"],
            Resource: [`arn:aws:s3:::${bucket}/*`],
          },
        ],
      };
      await s3.send(
        new PutBucketPolicyCommand({
          Bucket: bucket,
          Policy: JSON.stringify(policy),
        })
      );
      console.log(`[Storage] Applied public read policy for bucket: "${bucket}"`);
    } catch {
      // Catch silently — some S3-compatible environments restrict PutBucketPolicy
    }
  }
}

// ─── Two separate endpoint references ───────────────────────────────────────

//
// MINIO_ENDPOINT       — used by the S3 SDK for server-side operations.
//                        In Docker this is the internal hostname: http://minio:9000
//
// MINIO_PUBLIC_URL     — used when building URLs that are returned to browsers.
//                        Set this to your public-facing domain, e.g. https://api.example.com
//                        Falls back to MINIO_ENDPOINT if not set (fine for local dev).
//
const MINIO_S3_ENDPOINT = process.env.MINIO_ENDPOINT || "http://localhost:9000";
export const MINIO_PUBLIC_BASE = (
  process.env.MINIO_PUBLIC_URL || MINIO_S3_ENDPOINT
).replace(/\/$/, ""); // strip trailing slash

// S3 client configured to talk to local MinIO instance
export const s3 = new S3Client({
  endpoint: MINIO_S3_ENDPOINT,
  region: "us-east-1",          // MinIO requires any string here; value is ignored
  credentials: {
    accessKeyId: process.env.MINIO_ROOT_USER ?? "vaultr",
    secretAccessKey: process.env.MINIO_ROOT_PASSWORD ?? "",
  },
  forcePathStyle: true,          // Required for MinIO (vs AWS S3 virtual-hosted style)
  requestChecksumCalculation: "WHEN_REQUIRED", // Disable default CRC32 checksums for MinIO/S3-compatible compatibility
});

export const AVATAR_BUCKET = process.env.MINIO_BUCKET_AVATARS ?? "avatars";
export const ATTACHMENTS_BUCKET = process.env.MINIO_BUCKET_ATTACHMENTS ?? "attachments";

// Trigger self-healing initialization for both buckets immediately
ensureBucketExists(AVATAR_BUCKET, true).catch((e) =>
  console.error(`[Storage] Error initializing avatar bucket:`, e)
);
ensureBucketExists(ATTACHMENTS_BUCKET, false).catch((e) =>
  console.error(`[Storage] Error initializing attachments bucket:`, e)
);

// ─── URL rewriter ─────────────────────────────────────────────────────────────

// All known MinIO hostnames/bases that might appear in stored URLs (legacy or current)
const MINIO_AVATAR_PREFIXES = [
  // Internal Docker hostname
  "http://minio:9000",
  // Configured internal S3 endpoint (could be different in some setups)
  MINIO_S3_ENDPOINT.replace(/\/$/, ""),
  // Configured public MinIO URL (old approach before proxy)
  MINIO_PUBLIC_BASE,
  // Common local dev variants
  "http://localhost:9000",
  "http://localhost:9005",
];

/**
 * Rewrites any stored MinIO avatar URL to the app-side proxy path.
 *
 * New format:  /api/avatars/{userId}/avatar.{ext}
 * Old formats: http://minio:9000/avatars/…  →  /api/avatars/…
 *              https://apivaultr.example.com/avatars/… →  /api/avatars/…
 *
 * Safe to call with null / undefined — returns null in that case.
 * Pass-through for already-proxied or external URLs (Google avatars, etc.).
 */
export function toPublicUrl(url: string | null | undefined): string | null {
  if (!url) return null;

  // Already relative proxy path — leave as-is
  if (url.startsWith("/api/avatars/")) return url;

  // If it contains the proxy endpoint as an absolute path, rewrite it to relative
  if (url.includes("/api/avatars/")) {
    const match = url.match(/\/api\/avatars\/(.+)$/);
    if (match) {
      return `/api/avatars/${match[1]}`;
    }
  }

  const AVATAR_PATH_PREFIX = `/avatars/`;

  for (const prefix of MINIO_AVATAR_PREFIXES) {
    if (!prefix) continue;
    const full = prefix.replace(/\/$/, "") + AVATAR_PATH_PREFIX;
    if (url.startsWith(full)) {
      const key = url.slice(full.length); // e.g. "userId/avatar.webp"
      return `/api/avatars/${key}`;
    }
  }

  return url; // external URL (Google avatars, etc.) — leave as-is
}


// ─── Avatars ──────────────────────────────────────────────────────────────────

/**
 * Upload a user's profile avatar.
 * Returns the public URL of the uploaded file.
 *
 * Naming convention: avatars/{userId}/avatar.{ext}
 * Overwriting the same key updates the avatar in-place.
 */
export async function uploadAvatar(
  userId: string,
  file: Buffer,
  contentType: string,
  extension = "webp"
): Promise<string> {
  const key = `${userId}/avatar.${extension}`;

  await ensureBucketExists(AVATAR_BUCKET, true);

  await s3.send(
    new PutObjectCommand({
      Bucket: AVATAR_BUCKET,
      Key: key,
      Body: file,
      ContentType: contentType,
    })
  );

  // Return the relative app-proxy URL — browser calls /api/avatars/{key} relative to origin.
  return `/api/avatars/${key}`;
}

export async function deleteAvatar(userId: string, extension = "webp"): Promise<void> {
  try {
    const prefix = `${userId}/`;
    const listed = await s3.send(
      new ListObjectsV2Command({ Bucket: AVATAR_BUCKET, Prefix: prefix })
    );

    const keys = (listed.Contents ?? []).map((obj) => obj.Key).filter(Boolean) as string[];
    if (keys.length > 0) {
      await Promise.all(
        keys.map((k) => s3.send(new DeleteObjectCommand({ Bucket: AVATAR_BUCKET, Key: k })))
      );
    } else {
      const key = `${userId}/avatar.${extension}`;
      await s3.send(new DeleteObjectCommand({ Bucket: AVATAR_BUCKET, Key: key }));
    }
  } catch {
    // Catch silently if bucket or objects do not exist
  }
}

// ─── Attachments ──────────────────────────────────────────────────────────────
// Files are AES-GCM encrypted client-side before upload.
// The server stores opaque encrypted bytes — it never sees plaintext content.
// Key pattern: {userId}/{vaultItemId}/{attachmentId}.enc

/**
 * Upload an encrypted file attachment to MinIO.
 * Returns the S3 key (stored in the vault_attachments DB row).
 */
export async function uploadAttachment(
  userId: string,
  vaultItemId: string,
  attachmentId: string,
  encryptedBytes: Buffer,
  mimeType: string
): Promise<string> {
  const key = `${userId}/${vaultItemId}/${attachmentId}.enc`;

  await ensureBucketExists(ATTACHMENTS_BUCKET, false);

  await s3.send(
    new PutObjectCommand({
      Bucket: ATTACHMENTS_BUCKET,
      Key: key,
      Body: encryptedBytes,
      ContentType: "application/octet-stream",
      Metadata: { "x-original-mime": mimeType },
    })
  );

  return key;
}

/**
 * Delete a single attachment by its S3 key.
 */
export async function deleteAttachment(s3Key: string): Promise<void> {
  await s3.send(new DeleteObjectCommand({ Bucket: ATTACHMENTS_BUCKET, Key: s3Key }));
}

/**
 * Bulk-delete all attachments belonging to a vault item.
 * Called when a vault item is hard-deleted so no orphaned S3 objects remain.
 */
export async function deleteAttachmentsByVaultItem(
  userId: string,
  vaultItemId: string
): Promise<void> {
  const prefix = `${userId}/${vaultItemId}/`;
  const listed = await s3.send(
    new ListObjectsV2Command({ Bucket: ATTACHMENTS_BUCKET, Prefix: prefix })
  );

  const keys = (listed.Contents ?? []).map((obj) => obj.Key).filter(Boolean) as string[];
  await Promise.all(keys.map((k) => deleteAttachment(k)));
}

/**
 * Bulk-delete all attachments belonging to a user across all vault items.
 * Called on account deletion or scheduled vault wipe.
 */
export async function deleteAllUserAttachments(userId: string): Promise<void> {
  const prefix = `${userId}/`;
  const listed = await s3.send(
    new ListObjectsV2Command({ Bucket: ATTACHMENTS_BUCKET, Prefix: prefix })
  );

  const keys = (listed.Contents ?? []).map((obj) => obj.Key).filter(Boolean) as string[];
  await Promise.all(keys.map((k) => deleteAttachment(k)));
}

function isNoSuchBucketError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number } };
  return (
    e.name === "NoSuchBucket" ||
    e.Code === "NoSuchBucket" ||
    e.$metadata?.httpStatusCode === 404
  );
}

async function emptyBucket(bucket: string): Promise<void> {
  try {
    let continuationToken: string | undefined;
    do {
      const listed = await s3.send(
        new ListObjectsV2Command({
          Bucket: bucket,
          ContinuationToken: continuationToken,
        })
      );
      const keys = (listed.Contents ?? []).map((obj) => obj.Key).filter(Boolean) as string[];
      if (keys.length > 0) {
        await Promise.all(
          keys.map((k) => s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: k })))
        );
      }
      continuationToken = listed.IsTruncated ? listed.NextContinuationToken : undefined;
    } while (continuationToken);
  } catch (err) {
    if (isNoSuchBucketError(err)) return;
    throw err;
  }
}

/**
 * Deletes every object in the attachments and avatars buckets during a system truncate.
 * Propagates unexpected storage errors while treating absent buckets as empty.
 */
export async function purgeAllBuckets(): Promise<void> {
  await Promise.all([emptyBucket(ATTACHMENTS_BUCKET), emptyBucket(AVATAR_BUCKET)]);
}

/**
 * Generate a short-lived pre-signed URL so the browser can download
 * an encrypted attachment directly from MinIO (bypassing Next.js).
 * Default TTL: 5 minutes. The client decrypts the file after download.
 */
export async function getAttachmentPresignedUrl(
  s3Key: string,
  ttlSeconds = 300
): Promise<string> {
  return getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: ATTACHMENTS_BUCKET, Key: s3Key }),
    { expiresIn: ttlSeconds }
  );
}

/**
 * Generate a short-lived pre-signed URL for any private file (generic helper).
 */
export async function getPresignedUrl(
  bucket: string,
  key: string,
  expiresInSeconds = 3600
): Promise<string> {
  return getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: bucket, Key: key }),
    { expiresIn: expiresInSeconds }
  );
}

/**
 * Retrieve the raw encrypted binary byte contents of an attachment directly from S3.
 */
export async function getAttachmentBytes(s3Key: string): Promise<Uint8Array> {
  const response = await s3.send(
    new GetObjectCommand({ Bucket: ATTACHMENTS_BUCKET, Key: s3Key })
  );
  const data = await response.Body?.transformToByteArray();
  if (data === undefined) {
    throw new Error("Failed to read S3 object body");
  }
  return data;
}

/**
 * Retrieve the raw encrypted text contents of an attachment directly from S3.
 */
export async function getAttachmentContent(s3Key: string): Promise<string> {
  const bytes = await getAttachmentBytes(s3Key);
  return Buffer.from(bytes).toString("utf-8");
}

