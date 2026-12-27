/**
 * Safe URL parsing and sanitization helpers for VaultR extension UI & worker.
 * Prevents untrusted schemes (javascript:, data:text/html, data:image/svg+xml)
 * from reaching `<img src>`, `chrome.tabs.create`, or server API clients.
 */

export const DEFAULT_SERVER_URL = "https://vaultr.cvweb.qzz.io";

const SAFE_RASTER_DATA_IMAGE_RE =
  /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$/i;

const EXPLICIT_SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

export function stripTrailingChar(value: string, char: string): string {
  if (!value || char.length !== 1) return value;
  let end = value.length;
  const code = char.charCodeAt(0);
  while (end > 0 && value.charCodeAt(end - 1) === code) {
    end--;
  }
  return end === value.length ? value : value.slice(0, end);
}

/**
 * Validates and normalizes a VaultR server base URL.
 * Accepts only `https:` or `http:` URLs without embedded credentials.
 */
export function sanitizeServerUrl(raw?: string | null): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    parsed.search = "";
    parsed.hash = "";
    return stripTrailingChar(parsed.href, "/");
  } catch {
    return null;
  }
}

export function normalizeServerUrlOrDefault(raw?: string | null): string {
  return sanitizeServerUrl(raw) || DEFAULT_SERVER_URL;
}

/**
 * Resolves a safe image source URL for account avatars (`https:`, `http:`, or
 * safe raster `data:image/(png|jpeg|jpg|gif|webp);base64,...` data URIs).
 */
export function sanitizeAvatarUrl(url?: string | null, serverUrl?: string | null): string {
  if (typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";

  if (SAFE_RASTER_DATA_IMAGE_RE.test(trimmed)) {
    return trimmed;
  }

  // Reject all other data: URIs (including image/svg+xml, text/html) or dangerous schemes
  if (trimmed.toLowerCase().startsWith("data:")) {
    return "";
  }

  try {
    if (!EXPLICIT_SCHEME_RE.test(trimmed)) {
      const baseOrigin = normalizeServerUrlOrDefault(serverUrl);
      const cleanPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
      const resolved = new URL(cleanPath, `${baseOrigin}/`);
      if (resolved.protocol !== "https:" && resolved.protocol !== "http:") {
        return "";
      }
      if (resolved.username || resolved.password) {
        return "";
      }
      return resolved.href;
    }

    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return "";
    }
    if (parsed.username || parsed.password) {
      return "";
    }
    return parsed.href;
  } catch {
    return "";
  }
}
