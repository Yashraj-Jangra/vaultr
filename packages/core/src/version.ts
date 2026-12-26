/**
 * VaultR 2026 — Universal Versioning & Build Metadata Source of Truth
 * Synchronized across Web App, Browser Extension, Mobile App, and Core Libraries.
 */

export const VAULTR_VERSION = "0.2.15";
export const VAULTR_MOBILE_VERSION = "0.2.15";
export const VAULTR_RELEASE_YEAR = "2026";
export const VAULTR_EDITION = "VaultR 2026";
export const VAULTR_BUILD_NUMBER = "2026.12.27";
export const VAULTR_BUILD_CHANNEL: "stable" | "preview" | "nightly" = "stable";

export const VAULTR_GITHUB_REPO_OWNER = "Yashraj-Jangra";
export const VAULTR_GITHUB_REPO_NAME = "vaultr";
export const VAULTR_GITHUB_REPO_SLUG = `${VAULTR_GITHUB_REPO_OWNER}/${VAULTR_GITHUB_REPO_NAME}`;
export const VAULTR_GITHUB_REPO_URL = `https://github.com/${VAULTR_GITHUB_REPO_SLUG}`;
export const VAULTR_GITHUB_RELEASES_URL = `${VAULTR_GITHUB_REPO_URL}/releases`;
export const VAULTR_GITHUB_LATEST_RELEASE_API = `https://api.github.com/repos/${VAULTR_GITHUB_REPO_SLUG}/releases/latest`;

export const VAULTR_UPDATE_CHECK_TIMEOUT_MS = 8_000;
export const VAULTR_UPDATE_CHECK_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6 hours
export const VAULTR_UPDATE_PROMPT_SNOOZE_MS = 24 * 60 * 60 * 1000; // 24 hours

export const VAULTR_SESSION_DURATION_DAYS = 30;
export const VAULTR_SESSION_EXPIRES_IN_SECONDS = 60 * 60 * 24 * VAULTR_SESSION_DURATION_DAYS;
export const VAULTR_SESSION_EXPIRES_IN_MS = VAULTR_SESSION_EXPIRES_IN_SECONDS * 1000;
export const VAULTR_SESSION_UPDATE_AGE_SECONDS = 60 * 60 * 24; // refresh token daily while active

export const VAULTR_CRYPTO_SPEC = {
  algorithm: "AES-256-GCM",
  kdf: "PBKDF2-SHA-256",
  iterations: 100000,
  ivLengthBytes: 12,
  tagLengthBits: 128,
  keyLengthBits: 256,
  architecture: "Zero-Knowledge Client-Side Encryption",
} as const;

export const VAULTR_OFFICIAL_LINKS = {
  github: VAULTR_GITHUB_REPO_URL,
  releases: VAULTR_GITHUB_RELEASES_URL,
  docs: "/docs",
  changelog: "/changelog",
  security: "/security",
  privacy: "/privacy",
  terms: "/terms",
  about: "/about",
  support: "/settings/support",
} as const;

/**
 * Returns a human-friendly version string e.g. "VaultR 2026 v0.2.4"
 */
export function getAppVersionString(platform?: "web" | "extension" | "mobile"): string {
  const version = platform === "mobile" ? VAULTR_MOBILE_VERSION : VAULTR_VERSION;
  const prefix = platform ? `VaultR ${platform.charAt(0).toUpperCase() + platform.slice(1)}` : VAULTR_EDITION;
  return `${prefix} v${version}`;
}

/**
 * Returns full technical build signature e.g. "VaultR 2026 v0.2.4 (Build 2026.08.16 · Stable)"
 */
export function getBuildSignature(platform?: "web" | "extension" | "mobile"): string {
  const versionStr = getAppVersionString(platform);
  return `${versionStr} (Build ${VAULTR_BUILD_NUMBER} · ${VAULTR_BUILD_CHANNEL.toUpperCase()})`;
}

/**
 * Diagnostic bundle structure for user support and system telemetry
 */
export interface DiagnosticBundle {
  appName: string;
  version: string;
  buildNumber: string;
  channel: string;
  platform: string;
  timestamp: string;
  userAgent?: string;
  cryptoSubtleSupported?: boolean;
  storageEstimateMb?: number;
}
