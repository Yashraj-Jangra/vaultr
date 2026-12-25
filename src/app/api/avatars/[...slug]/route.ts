/**
 * src/app/api/avatars/[...slug]/route.ts
 *
 * Proxy endpoint for serving user avatars from the private MinIO bucket.
 * The browser requests /api/avatars/{userId}/avatar.{ext} and this route
 * fetches the object from MinIO using server-side S3 credentials and streams
 * it back — no public bucket policy needed.
 *
 * URLs are cached at the edge for 1 year (immutable). Re-uploads overwrite
 * the same key so the path stays stable; browsers receive fresh content
 * because the CDN/cache busting is handled by the filename key.
 */

export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { s3, AVATAR_BUCKET } from "@/lib/storage";

const SAFE_SEGMENT_RE = /^[A-Za-z0-9._-]+$/;
const SAFE_IMAGE_MIME_RE = /^image\/(?:png|jpeg|jpg|webp|gif)$/i;

function isValidAvatarSlug(slug: string[] | undefined): slug is string[] {
  if (!slug || slug.length === 0 || slug.length > 2) return false;
  return slug.every(
    (seg) =>
      typeof seg === "string" &&
      seg.length > 0 &&
      seg !== "." &&
      seg !== ".." &&
      SAFE_SEGMENT_RE.test(seg)
  );
}

function parseIfNoneMatchTags(header: string): string[] {
  const tags: string[] = [];
  let current = "";
  let inQuotes = false;
  let escaped = false;

  for (let i = 0; i < header.length; i++) {
    const ch = header[i];
    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }
    if (ch === "\\" && inQuotes) {
      current += ch;
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inQuotes = !inQuotes;
      current += ch;
      continue;
    }
    if (ch === "," && !inQuotes) {
      const trimmed = current.trim();
      if (trimmed) tags.push(trimmed);
      current = "";
      continue;
    }
    current += ch;
  }

  const last = current.trim();
  if (last) tags.push(last);
  return tags;
}

function normalizeEntityTag(tag: string): string {
  return tag.startsWith("W/") ? tag.slice(2).trim() : tag.trim();
}

function matchesIfNoneMatch(header: string | null, currentEtag: string): boolean {
  if (!header) return false;
  const trimmed = header.trim();
  if (!trimmed) return false;
  if (trimmed === "*") return true;

  const target = normalizeEntityTag(currentEtag);
  return parseIfNoneMatchTags(trimmed).some((tag) => {
    if (tag === "*") return true;
    return normalizeEntityTag(tag) === target;
  });
}

async function releaseS3Body(body: unknown): Promise<void> {
  if (!body || typeof body !== "object") return;
  const stream = body as {
    destroy?: () => void;
    cancel?: () => Promise<unknown>;
    transformToByteArray?: () => Promise<Uint8Array>;
  };
  try {
    if (typeof stream.destroy === "function") {
      stream.destroy();
    } else if (typeof stream.cancel === "function") {
      await stream.cancel();
    } else if (typeof stream.transformToByteArray === "function") {
      await stream.transformToByteArray();
    }
  } catch {
    // Ignore stream teardown errors
  }
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string[] }> }
) {
  try {
    const { slug } = await params;
    if (!isValidAvatarSlug(slug)) {
      return new NextResponse("Not found", { status: 404 });
    }

    const key = slug.join("/"); // e.g. "abc123/avatar.webp"

    const obj = await s3.send(
      new GetObjectCommand({ Bucket: AVATAR_BUCKET, Key: key })
    );

    if (!obj.Body) {
      return new NextResponse("Not found", { status: 404 });
    }

    const etag = obj.ETag || undefined;
    if (etag && matchesIfNoneMatch(req.headers.get("if-none-match"), etag)) {
      await releaseS3Body(obj.Body);
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: etag,
          "Cache-Control": "public, max-age=300, must-revalidate",
        },
      });
    }

    const bytes = Buffer.from(await obj.Body.transformToByteArray());
    const rawContentType = (obj.ContentType || "").split(";")[0].trim();
    const safeContentType = SAFE_IMAGE_MIME_RE.test(rawContentType)
      ? rawContentType
      : "image/webp";

    const headers: Record<string, string> = {
      "Content-Type": safeContentType,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "public, max-age=300, must-revalidate",
      "X-Content-Type-Options": "nosniff",
    };
    if (etag) headers["ETag"] = etag;

    return new NextResponse(bytes, { status: 200, headers });
  } catch (err: any) {
    if (
      err.name === "NoSuchKey" ||
      err.$metadata?.httpStatusCode === 404
    ) {
      return new NextResponse("Not found", { status: 404 });
    }
    console.error("[GET /api/avatars]", err);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
