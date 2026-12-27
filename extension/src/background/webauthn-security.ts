/**
 * WebAuthn sender-origin & relying-party authorization helpers for VaultR service worker.
 * Derives caller identity strictly from browser-provided `MessageSender` metadata
 * and enforces W3C WebAuthn RP ID / credential scoping rules.
 */

import { extractDomainHost, getBaseRootDomain, isIpAddress } from "@vaultr/core";
import { stripTrailingChar } from "../services/url-safety";

export interface TrustedOrigin {
  origin: string;
  hostname: string;
  protocol: "https:" | "http:";
}

export interface SenderMetadata {
  id?: string;
  origin?: string;
  url?: string;
  tab?: { id?: number; url?: string };
}

function isLocalhostHost(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "[::1]"
  );
}

/**
 * Verifies that an incoming runtime message originated strictly inside
 * VaultR's own extension pages (`chrome-extension://<id>/...`), never from a web tab.
 */
export function isExtensionUiSender(sender: SenderMetadata | undefined, extensionId: string): boolean {
  if (!sender || !extensionId) return false;
  if (sender.id && sender.id !== extensionId) return false;

  const extOrigin = `chrome-extension://${extensionId}`;
  const extPrefix = `${extOrigin}/`;
  const senderUrl = sender.url || "";
  const originMatches = sender.origin === extOrigin || senderUrl.startsWith(extPrefix);
  if (!originMatches) return false;

  if (sender.tab?.url && !sender.tab.url.startsWith(extPrefix)) {
    return false;
  }

  return true;
}

/**
 * Extracts a trusted `http:` / `https:` web origin from browser `sender` metadata.
 * Rejects opaque `"null"` origins (e.g., sandboxed frames), `about:`, `data:`, and file URLs.
 */
export function resolveTrustedSenderUrl(sender: SenderMetadata | undefined): TrustedOrigin | null {
  if (!sender) return null;
  if (sender.origin === "null") return null;

  const candidate =
    sender.origin && sender.origin !== "null"
      ? sender.origin
      : sender.url || sender.tab?.url || "";

  if (!candidate) return null;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    if (parsed.username || parsed.password || !parsed.hostname) {
      return null;
    }
    const hostname = stripTrailingChar(parsed.hostname.toLowerCase(), ".");
    if (!hostname) return null;
    return {
      origin: parsed.origin,
      hostname,
      protocol: parsed.protocol,
    };
  } catch {
    return null;
  }
}

/**
 * Resolves a trusted WebAuthn caller origin (`https:`, or loopback `http://localhost` / `127.0.0.1`).
 */
export function resolveTrustedWebAuthnOrigin(sender: SenderMetadata | undefined): TrustedOrigin | null {
  const resolved = resolveTrustedSenderUrl(sender);
  if (!resolved) return null;
  if (resolved.protocol === "http:" && !isLocalhostHost(resolved.hostname)) {
    return null;
  }
  return resolved;
}

export function normalizeRpId(rpId?: string | null): string {
  if (typeof rpId !== "string") return "";
  return stripTrailingChar(rpId.trim().toLowerCase(), ".");
}

/**
 * Validates that a requested WebAuthn `rpId` is permitted for `callerHostname`
 * per W3C WebAuthn Level 2/3 RP ID scope rules and PSL suffix isolation.
 */
export function validateWebAuthnRpId(requestedRpId: unknown, callerHostname: string): string | null {
  const caller = normalizeRpId(callerHostname);
  if (!caller) return null;

  if (requestedRpId === undefined || requestedRpId === null || (typeof requestedRpId === "string" && !requestedRpId.trim())) {
    return caller;
  }
  if (typeof requestedRpId !== "string") {
    return null;
  }

  const rpId = normalizeRpId(requestedRpId);
  if (!rpId || rpId.length > 253) return null;

  // Allow exact host match (including localhost / IP dev environments)
  if (rpId === caller) {
    return rpId;
  }

  // Reject scheme/port/path/whitespace/invalid host syntax in non-exact RP IDs
  if (!/^[a-z0-9.-]+$/.test(rpId) || rpId.includes("..") || rpId.startsWith("-") || rpId.endsWith("-")) {
    return null;
  }
  if (!rpId.includes(".") || isIpAddress(rpId) || isIpAddress(caller)) {
    return null;
  }

  // rpId must be a strict domain suffix of callerHostname
  if (!caller.endsWith(`.${rpId}`)) {
    return null;
  }

  // Ensure neither caller nor rpId crosses a public/private hosting suffix boundary
  const callerRoot = getBaseRootDomain(caller);
  const rpRoot = getBaseRootDomain(rpId);
  if (!callerRoot || !rpRoot || callerRoot !== rpRoot) {
    return null;
  }
  if (rpId !== rpRoot && !rpId.endsWith(`.${rpRoot}`)) {
    return null;
  }

  return rpId;
}

/**
 * Enforces exact RP binding between a stored passkey credential and the verified request RP ID.
 */
export function isCredentialRpMatch(
  storedRpIdRaw: string | undefined | null,
  itemDomain: string | undefined | null,
  verifiedRpId: string
): boolean {
  const targetRp = normalizeRpId(verifiedRpId);
  if (!targetRp) return false;

  const explicitRp = normalizeRpId(storedRpIdRaw);
  const effectiveStoredRp = explicitRp || normalizeRpId(extractDomainHost(itemDomain || ""));
  if (!effectiveStoredRp) return false;

  return effectiveStoredRp === targetRp;
}
