/**
 * Mobile GitHub Releases Update Service
 * Persists ETag/cooldown/snooze state in AsyncStorage and hands APK downloads
 * directly to the external system browser via Linking.openURL.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { Linking, Platform } from "react-native";
import {
  VAULTR_BUILD_CHANNEL,
  VAULTR_GITHUB_RELEASES_URL,
  VAULTR_MOBILE_VERSION,
  VAULTR_UPDATE_CHECK_COOLDOWN_MS,
  VAULTR_UPDATE_PROMPT_SNOOZE_MS,
  GithubReleaseInfo,
  checkGithubReleaseUpdate,
  isNewerVersion,
  isTrustedGithubReleaseUrl,
} from "@vaultr/core";

const UPDATE_CACHE_KEY = "vaultr_update_cache_v1";

export interface StoredUpdateCache {
  lastCheckedAt: number | null;
  etag: string | null;
  latestRelease: GithubReleaseInfo | null;
  dismissedVersion: string | null;
  lastPromptedAt: number | null;
}

const DEFAULT_CACHE: StoredUpdateCache = {
  lastCheckedAt: null,
  etag: null,
  latestRelease: null,
  dismissedVersion: null,
  lastPromptedAt: null,
};

export async function loadUpdateCache(): Promise<StoredUpdateCache> {
  try {
    const raw = await AsyncStorage.getItem(UPDATE_CACHE_KEY);
    if (!raw) return { ...DEFAULT_CACHE };
    const parsed = JSON.parse(raw) as Partial<StoredUpdateCache>;
    return {
      lastCheckedAt: typeof parsed.lastCheckedAt === "number" ? parsed.lastCheckedAt : null,
      etag: typeof parsed.etag === "string" ? parsed.etag : null,
      latestRelease: parsed.latestRelease ?? null,
      dismissedVersion: typeof parsed.dismissedVersion === "string" ? parsed.dismissedVersion : null,
      lastPromptedAt: typeof parsed.lastPromptedAt === "number" ? parsed.lastPromptedAt : null,
    };
  } catch {
    return { ...DEFAULT_CACHE };
  }
}

export async function saveUpdateCache(patch: Partial<StoredUpdateCache>): Promise<StoredUpdateCache> {
  const current = await loadUpdateCache();
  const next: StoredUpdateCache = { ...current, ...patch };
  try {
    await AsyncStorage.setItem(UPDATE_CACHE_KEY, JSON.stringify(next));
  } catch {
    // Non-fatal storage error
  }
  return next;
}

export interface EvaluatedUpdateState {
  status: "up-to-date" | "update-available" | "rate-limited" | "error";
  release: GithubReleaseInfo | null;
  lastCheckedAt: number | null;
  dismissedVersion: string | null;
  errorMessage: string | null;
  shouldShowPopup: boolean;
}

function evaluatePopupEligibility(
  release: GithubReleaseInfo | null,
  cache: StoredUpdateCache,
  now: number,
  allowPrompt: boolean
): boolean {
  if (!allowPrompt || !release) return false;

  const isUpdate = isNewerVersion(release.tagName, VAULTR_MOBILE_VERSION, {
    allowPrerelease: VAULTR_BUILD_CHANNEL !== "stable",
  });
  if (!isUpdate) return false;

  // Automatic foreground popup only triggers on Android when a direct APK asset is published
  if (Platform.OS !== "android" || !release.apkAsset) return false;

  if (cache.dismissedVersion && cache.dismissedVersion === release.version) {
    return false;
  }

  if (cache.lastPromptedAt && now - cache.lastPromptedAt < VAULTR_UPDATE_PROMPT_SNOOZE_MS) {
    return false;
  }

  return true;
}

export async function runMobileUpdateCheck(options?: {
  force?: boolean;
  allowPrompt?: boolean;
}): Promise<EvaluatedUpdateState> {
  const force = Boolean(options?.force);
  const allowPrompt = options?.allowPrompt ?? !force;
  const now = Date.now();
  const cache = await loadUpdateCache();

  // Respect cooldown for background checks to conserve GitHub API quota
  if (
    !force &&
    cache.lastCheckedAt &&
    now - cache.lastCheckedAt < VAULTR_UPDATE_CHECK_COOLDOWN_MS &&
    cache.latestRelease
  ) {
    const isUpdate = isNewerVersion(cache.latestRelease.tagName, VAULTR_MOBILE_VERSION, {
      allowPrerelease: VAULTR_BUILD_CHANNEL !== "stable",
    });
    return {
      status: isUpdate ? "update-available" : "up-to-date",
      release: cache.latestRelease,
      lastCheckedAt: cache.lastCheckedAt,
      dismissedVersion: cache.dismissedVersion,
      errorMessage: null,
      shouldShowPopup: evaluatePopupEligibility(cache.latestRelease, cache, now, allowPrompt),
    };
  }

  const res = await checkGithubReleaseUpdate({
    currentVersion: VAULTR_MOBILE_VERSION,
    etag: force ? null : cache.etag,
    allowPrerelease: VAULTR_BUILD_CHANNEL !== "stable",
  });

  if (res.status === "not-modified") {
    const updated = await saveUpdateCache({ lastCheckedAt: res.checkedAt });
    const cachedRelease = updated.latestRelease;
    const isUpdate = cachedRelease
      ? isNewerVersion(cachedRelease.tagName, VAULTR_MOBILE_VERSION, {
          allowPrerelease: VAULTR_BUILD_CHANNEL !== "stable",
        })
      : false;

    return {
      status: isUpdate ? "update-available" : "up-to-date",
      release: cachedRelease,
      lastCheckedAt: res.checkedAt,
      dismissedVersion: updated.dismissedVersion,
      errorMessage: null,
      shouldShowPopup: evaluatePopupEligibility(cachedRelease, updated, now, allowPrompt),
    };
  }

  if (res.status === "update-available" || res.status === "up-to-date") {
    const updated = await saveUpdateCache({
      lastCheckedAt: res.checkedAt,
      etag: res.etag ?? cache.etag,
      latestRelease: res.release,
    });
    return {
      status: res.status,
      release: res.release,
      lastCheckedAt: res.checkedAt,
      dismissedVersion: updated.dismissedVersion,
      errorMessage: null,
      shouldShowPopup: evaluatePopupEligibility(res.release, updated, now, allowPrompt),
    };
  }

  // On rate limit or network failure, keep cached release metadata intact
  const cachedIsUpdate = cache.latestRelease
    ? isNewerVersion(cache.latestRelease.tagName, VAULTR_MOBILE_VERSION, {
        allowPrerelease: VAULTR_BUILD_CHANNEL !== "stable",
      })
    : false;

  return {
    status: res.status,
    release: cachedIsUpdate ? cache.latestRelease : null,
    lastCheckedAt: cache.lastCheckedAt,
    dismissedVersion: cache.dismissedVersion,
    errorMessage: res.message,
    shouldShowPopup: false,
  };
}

export async function snoozeUpdatePrompt(): Promise<void> {
  await saveUpdateCache({ lastPromptedAt: Date.now() });
}

export async function skipUpdateVersion(version: string): Promise<void> {
  await saveUpdateCache({ dismissedVersion: version, lastPromptedAt: Date.now() });
}

export async function openTrustedExternalUrl(targetUrl?: string | null): Promise<boolean> {
  const candidate = targetUrl || VAULTR_GITHUB_RELEASES_URL;
  if (!isTrustedGithubReleaseUrl(candidate)) {
    return false;
  }

  try {
    await Linking.openURL(candidate);
    return true;
  } catch {
    return false;
  }
}
