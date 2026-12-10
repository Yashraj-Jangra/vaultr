/**
 * VaultR 2026 — Cross-Platform GitHub Releases Update Checker & Asset Resolver
 * Shared across Mobile (Android/iOS), Browser Extension, and Web clients.
 */

import {
  VAULTR_GITHUB_LATEST_RELEASE_API,
  VAULTR_GITHUB_RELEASES_URL,
  VAULTR_GITHUB_REPO_NAME,
  VAULTR_GITHUB_REPO_OWNER,
  VAULTR_UPDATE_CHECK_TIMEOUT_MS,
} from "./version";

export interface ParsedSemVer {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
  raw: string;
}

export interface ReleaseAssetInfo {
  name: string;
  sizeBytes: number;
  contentType: string;
  downloadUrl: string;
  digest?: string;
}

export interface GithubReleaseInfo {
  tagName: string;
  version: string;
  title: string;
  body: string;
  highlights: string[];
  htmlUrl: string;
  publishedAt: string;
  isPrerelease: boolean;
  isDraft: boolean;
  apkAsset: ReleaseAssetInfo | null;
  extensionAsset: ReleaseAssetInfo | null;
  assets: ReleaseAssetInfo[];
}

export type UpdateCheckResult =
  | {
      status: "update-available";
      currentVersion: string;
      release: GithubReleaseInfo;
      etag?: string;
      checkedAt: number;
    }
  | {
      status: "up-to-date";
      currentVersion: string;
      release: GithubReleaseInfo;
      etag?: string;
      checkedAt: number;
    }
  | {
      status: "not-modified";
      currentVersion: string;
      etag?: string;
      checkedAt: number;
    }
  | {
      status: "rate-limited";
      currentVersion: string;
      retryAfterSeconds?: number;
      message: string;
      checkedAt: number;
    }
  | {
      status: "error";
      currentVersion: string;
      message: string;
      checkedAt: number;
    };

export interface CheckGithubReleaseOptions {
  currentVersion: string;
  etag?: string | null;
  allowPrerelease?: boolean;
  timeoutMs?: number;
  apiUrl?: string;
}

const TRUSTED_ASSET_HOSTS = new Set([
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
  "github-releases.githubusercontent.com",
]);

/**
 * Strips leading "v" and parses a SemVer 2.0 tag string cleanly.
 */
export function parseSemVer(input: string): ParsedSemVer | null {
  if (!input || typeof input !== "string") return null;
  const cleaned = input.trim().replace(/^v/i, "").split("+")[0];
  const [corePart, prePart] = cleaned.split("-", 2);
  const parts = corePart.split(".");
  if (parts.length < 2 || parts.length > 3) return null;

  const major = Number(parts[0]);
  const minor = Number(parts[1]);
  const patch = parts.length === 3 ? Number(parts[2]) : 0;

  if (
    !Number.isInteger(major) ||
    !Number.isInteger(minor) ||
    !Number.isInteger(patch) ||
    major < 0 ||
    minor < 0 ||
    patch < 0
  ) {
    return null;
  }

  return {
    major,
    minor,
    patch,
    prerelease: prePart ? prePart.split(".").filter(Boolean) : [],
    raw: input.trim(),
  };
}

function comparePreReleaseIdentifiers(a: string[], b: string[]): number {
  if (a.length === 0 && b.length === 0) return 0;
  // A stable version always has higher precedence than a pre-release version.
  if (a.length === 0) return 1;
  if (b.length === 0) return -1;

  const maxLen = Math.max(a.length, b.length);
  for (let i = 0; i < maxLen; i++) {
    if (i >= a.length) return -1;
    if (i >= b.length) return 1;

    const idA = a[i];
    const idB = b[i];
    const numA = /^\d+$/.test(idA) ? Number(idA) : null;
    const numB = /^\d+$/.test(idB) ? Number(idB) : null;

    if (numA !== null && numB !== null) {
      if (numA !== numB) return numA > numB ? 1 : -1;
    } else if (numA !== null) {
      return -1;
    } else if (numB !== null) {
      return 1;
    } else if (idA !== idB) {
      return idA > idB ? 1 : -1;
    }
  }
  return 0;
}

/**
 * Compares two SemVer strings: returns > 0 if `a > b`, < 0 if `a < b`, 0 if equal.
 */
export function compareSemVer(a: string, b: string): number {
  const parsedA = parseSemVer(a);
  const parsedB = parseSemVer(b);
  if (!parsedA || !parsedB) return 0;

  if (parsedA.major !== parsedB.major) return parsedA.major > parsedB.major ? 1 : -1;
  if (parsedA.minor !== parsedB.minor) return parsedA.minor > parsedB.minor ? 1 : -1;
  if (parsedA.patch !== parsedB.patch) return parsedA.patch > parsedB.patch ? 1 : -1;

  return comparePreReleaseIdentifiers(parsedA.prerelease, parsedB.prerelease);
}

/**
 * Returns true if candidateTag is strictly newer than currentVersion.
 */
export function isNewerVersion(
  candidateTag: string,
  currentVersion: string,
  options?: { allowPrerelease?: boolean }
): boolean {
  const parsed = parseSemVer(candidateTag);
  if (!parsed) return false;
  if (!options?.allowPrerelease && parsed.prerelease.length > 0) {
    return false;
  }
  return compareSemVer(candidateTag, currentVersion) > 0;
}

/**
 * Validates that external release & binary links strictly point to official GitHub release hosts.
 */
export function isTrustedGithubReleaseUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") return false;

    const host = parsed.hostname.toLowerCase();
    if (host === "github.com") {
      const expectedPrefix = `/${VAULTR_GITHUB_REPO_OWNER.toLowerCase()}/${VAULTR_GITHUB_REPO_NAME.toLowerCase()}/releases`;
      return parsed.pathname.toLowerCase().startsWith(expectedPrefix);
    }

    return TRUSTED_ASSET_HOSTS.has(host);
  } catch {
    return false;
  }
}

/**
 * Formats file byte size into concise MB/KB text (base-10 matching browser download managers).
 */
export function formatReleaseAssetSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes >= 1_000_000) {
    return `${(bytes / 1_000_000).toFixed(1)} MB`;
  }
  if (bytes >= 1_000) {
    return `${Math.round(bytes / 1_000)} KB`;
  }
  return `${bytes} B`;
}

/**
 * Extracts crisp human-readable highlight bullets from a GitHub release markdown body.
 */
export function extractReleaseHighlights(markdownBody: string, maxItems = 4): string[] {
  if (!markdownBody || typeof markdownBody !== "string") return [];

  const highlights: string[] = [];
  const lines = markdownBody.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith("|") || line.startsWith("---")) {
      continue;
    }

    if (/^[-*•]\s+/.test(line)) {
      const cleaned = line
        .replace(/^[-*•]\s+/, "")
        .replace(/\*\*(.*?)\*\*/g, "$1")
        .replace(/`([^`]+)`/g, "$1")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .trim();

      if (cleaned && !/sha-256/i.test(cleaned)) {
        highlights.push(cleaned.length > 140 ? `${cleaned.slice(0, 137)}...` : cleaned);
      }
    }

    if (highlights.length >= maxItems) break;
  }

  return highlights;
}

function normalizeAssetList(rawAssets: unknown): ReleaseAssetInfo[] {
  if (!Array.isArray(rawAssets)) return [];
  const list: ReleaseAssetInfo[] = [];

  for (const item of rawAssets) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const name = typeof record.name === "string" ? record.name.trim() : "";
    const downloadUrl =
      typeof record.browser_download_url === "string" ? record.browser_download_url.trim() : "";
    const sizeBytes = typeof record.size === "number" ? record.size : 0;
    const contentType = typeof record.content_type === "string" ? record.content_type : "";
    const digest = typeof record.digest === "string" ? record.digest : undefined;

    if (!name || !isTrustedGithubReleaseUrl(downloadUrl)) continue;
    list.push({ name, sizeBytes, contentType, downloadUrl, digest });
  }

  return list;
}

function selectAssetByPriority(
  assets: ReleaseAssetInfo[],
  matchers: Array<(asset: ReleaseAssetInfo) => boolean>
): ReleaseAssetInfo | null {
  for (const matcher of matchers) {
    const found = assets.find(matcher);
    if (found) return found;
  }
  return null;
}

/**
 * Normalizes a raw GitHub Releases API payload into a validated GithubReleaseInfo model.
 */
export function normalizeGithubReleasePayload(raw: unknown): GithubReleaseInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const tagName = typeof record.tag_name === "string" ? record.tag_name.trim() : "";
  const parsed = parseSemVer(tagName);
  if (!tagName || !parsed) return null;

  const htmlUrlCandidate = typeof record.html_url === "string" ? record.html_url.trim() : "";
  const htmlUrl = isTrustedGithubReleaseUrl(htmlUrlCandidate)
    ? htmlUrlCandidate
    : VAULTR_GITHUB_RELEASES_URL;

  const assets = normalizeAssetList(record.assets);
  const apkAsset = selectAssetByPriority(assets, [
    (a) => a.name.toLowerCase().endsWith(".apk") && !a.name.toLowerCase().includes("debug"),
    (a) => a.name.toLowerCase().endsWith(".apk"),
  ]);
  const extensionAsset = selectAssetByPriority(assets, [
    (a) => a.name.toLowerCase().includes("extension") && a.name.toLowerCase().endsWith(".zip"),
    (a) => a.name.toLowerCase().endsWith(".zip"),
  ]);

  const body = typeof record.body === "string" ? record.body : "";
  const title =
    typeof record.name === "string" && record.name.trim() ? record.name.trim() : `VaultR ${tagName}`;
  const publishedAt = typeof record.published_at === "string" ? record.published_at : "";

  return {
    tagName,
    version: `${parsed.major}.${parsed.minor}.${parsed.patch}`,
    title,
    body,
    highlights: extractReleaseHighlights(body),
    htmlUrl,
    publishedAt,
    isPrerelease: Boolean(record.prerelease),
    isDraft: Boolean(record.draft),
    apkAsset,
    extensionAsset,
    assets,
  };
}

/**
 * Checks GitHub Releases API for a newer version using conditional ETag caching.
 */
export async function checkGithubReleaseUpdate(
  options: CheckGithubReleaseOptions
): Promise<UpdateCheckResult> {
  const {
    currentVersion,
    etag,
    allowPrerelease = false,
    timeoutMs = VAULTR_UPDATE_CHECK_TIMEOUT_MS,
    apiUrl = VAULTR_GITHUB_LATEST_RELEASE_API,
  } = options;

  const checkedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
    };
    if (etag) {
      headers["If-None-Match"] = etag;
    }

    const res = await fetch(apiUrl, {
      method: "GET",
      headers,
      signal: controller.signal,
    });

    if (res.status === 304) {
      return {
        status: "not-modified",
        currentVersion,
        etag: etag || undefined,
        checkedAt,
      };
    }

    if (res.status === 403 || res.status === 429) {
      const resetHeader = res.headers.get("X-RateLimit-Reset");
      const retryAfterSeconds = resetHeader
        ? Math.max(0, Number(resetHeader) - Math.floor(Date.now() / 1000))
        : undefined;
      return {
        status: "rate-limited",
        currentVersion,
        retryAfterSeconds,
        message: "GitHub API rate limit temporarily reached. You can still view releases directly.",
        checkedAt,
      };
    }

    if (!res.ok) {
      return {
        status: "error",
        currentVersion,
        message: `GitHub Releases returned HTTP ${res.status}.`,
        checkedAt,
      };
    }

    const rawJson = await res.json();
    const release = normalizeGithubReleasePayload(rawJson);
    if (!release) {
      return {
        status: "error",
        currentVersion,
        message: "Received an invalid release payload from GitHub.",
        checkedAt,
      };
    }

    if (release.isDraft || (!allowPrerelease && release.isPrerelease)) {
      return {
        status: "up-to-date",
        currentVersion,
        release,
        etag: res.headers.get("ETag") || undefined,
        checkedAt,
      };
    }

    const hasNewer = isNewerVersion(release.tagName, currentVersion, { allowPrerelease });
    return {
      status: hasNewer ? "update-available" : "up-to-date",
      currentVersion,
      release,
      etag: res.headers.get("ETag") || undefined,
      checkedAt,
    };
  } catch (err: any) {
    const isAbort = err?.name === "AbortError";
    return {
      status: "error",
      currentVersion,
      message: isAbort
        ? "Update check timed out. Check your internet connection and try again."
        : err?.message || "Unable to reach GitHub Releases.",
      checkedAt,
    };
  } finally {
    clearTimeout(timer);
  }
}
