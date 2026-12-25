/**
 * Resolves avatar image URI for React Native Image component.
 * Converts relative server paths (/api/settings/avatar/... or /api/avatars/...) to full absolute HTTP URLs.
 * Handles Android Emulator localhost -> 10.0.2.2 loopback mapping.
 */
import { Platform } from "react-native";

const SAFE_RASTER_DATA_IMAGE_RE =
  /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$/i;

function isHostnameOrSubdomain(hostname: string, root: string): boolean {
  const clean = hostname.toLowerCase();
  return clean === root || clean.endsWith(`.${root}`);
}

function normalizeServerOrigin(serverUrl?: string | null): string {
  const fallback = "https://vaultr.cvweb.qzz.io";
  const raw = typeof serverUrl === "string" && serverUrl.trim() ? serverUrl.trim() : fallback;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return fallback;
    }
    if (Platform.OS === "android" && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")) {
      parsed.hostname = "10.0.2.2";
    }
    let href = parsed.href;
    while (href.endsWith("/")) href = href.slice(0, -1);
    return href;
  } catch {
    return fallback;
  }
}

export function getAvatarUri(image?: string | null, serverUrl?: string | null): string | null {
  if (!image || typeof image !== "string" || !image.trim()) return null;

  const trimmed = image.trim();

  // Local device URIs or strict raster image Base64 data URIs
  if (
    trimmed.startsWith("file://") ||
    trimmed.startsWith("content://") ||
    SAFE_RASTER_DATA_IMAGE_RE.test(trimmed)
  ) {
    return trimmed;
  }

  if (trimmed.toLowerCase().startsWith("data:")) {
    return null;
  }

  const cleanServer = normalizeServerOrigin(serverUrl);

  try {
    if (!trimmed.startsWith("/")) {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return null;
      }

      const host = parsed.hostname.toLowerCase();
      if (
        parsed.protocol === "https:" &&
        (isHostnameOrSubdomain(host, "googleusercontent.com") ||
          isHostnameOrSubdomain(host, "gravatar.com") ||
          isHostnameOrSubdomain(host, "githubusercontent.com"))
      ) {
        return parsed.href;
      }

      const apiIdx = parsed.pathname.indexOf("/api/avatars/");
      if (apiIdx !== -1) {
        return `${cleanServer}${parsed.pathname.slice(apiIdx)}`;
      }

      const directIdx = parsed.pathname.indexOf("/avatars/");
      if (directIdx !== -1) {
        const remainder = parsed.pathname.slice(directIdx + "/avatars/".length);
        if (remainder) {
          return `${cleanServer}/api/avatars/${remainder}`;
        }
      }

      if (Platform.OS === "android" && (host === "localhost" || host === "127.0.0.1")) {
        parsed.hostname = "10.0.2.2";
      }
      return parsed.href;
    }
  } catch {
    return null;
  }

  const apiIdx = trimmed.indexOf("/api/avatars/");
  if (apiIdx !== -1) {
    return `${cleanServer}${trimmed.slice(apiIdx)}`;
  }

  const directIdx = trimmed.indexOf("/avatars/");
  if (directIdx !== -1) {
    const remainder = trimmed.slice(directIdx + "/avatars/".length);
    if (remainder) {
      return `${cleanServer}/api/avatars/${remainder}`;
    }
  }

  const cleanPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${cleanServer}${cleanPath}`;
}
