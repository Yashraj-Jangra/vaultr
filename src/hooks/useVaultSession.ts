"use client";

/**
 * useVaultSession
 *
 * Persists the vault unlock state across page navigations and refreshes
 * within the same browser tab session (sessionStorage — cleared when tab closes).
 *
 * The raw master password is cached in sessionStorage so the key can be
 * silently re-derived on remount without prompting the user again.
 * This is equivalent to the in-session caching used by most password managers.
 */

const SESSION_KEY_PREFIX = "vaultr_session_";

export interface VaultSession {
  masterPassword: string;
  unlockedAt: number; // Unix ms timestamp
}

function sessionKey(uid: string) {
  return `${SESSION_KEY_PREFIX}${uid}`;
}

/** Save the unlock session. */
export function saveVaultSession(uid: string, masterPassword: string): void {
  if (typeof window === "undefined") return;
  const data: VaultSession = {
    masterPassword,
    unlockedAt: Date.now(),
  };
  sessionStorage.setItem(sessionKey(uid), JSON.stringify(data));
}

/** Load and validate the session. Returns null if expired or missing. */
export function loadVaultSession(
  uid: string,
  timeoutMinutes: number
): VaultSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(sessionKey(uid));
    if (!raw) return null;
    const data: VaultSession = JSON.parse(raw);

    // If timeout is 0, session never expires (until tab close)
    if (timeoutMinutes > 0) {
      const ageMs = Date.now() - data.unlockedAt;
      const maxMs = timeoutMinutes * 60 * 1000;
      if (ageMs > maxMs) {
        clearVaultSession(uid);
        return null;
      }
    }

    return data;
  } catch {
    return null;
  }
}

let lastRefreshTime = 0;

/** Refresh the "last active" timestamp on the session (throttled to at most once per 30s). */
export function refreshVaultSession(uid: string, force = false): void {
  if (typeof window === "undefined") return;
  const now = Date.now();
  if (!force && now - lastRefreshTime < 30_000) return;
  try {
    const raw = sessionStorage.getItem(sessionKey(uid));
    if (!raw) return;
    const data: VaultSession = JSON.parse(raw);
    data.unlockedAt = now;
    sessionStorage.setItem(sessionKey(uid), JSON.stringify(data));
    lastRefreshTime = now;
  } catch {
    // ignore
  }
}

/** Remove the session (on lock or sign-out). */
export function clearVaultSession(uid: string): void {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(sessionKey(uid));
}

// Async vault work retains its original signal so it cannot restore
// credentials after the authenticated identity changes or signs out.
let activeVaultAuth: { uid: string; controller: AbortController } | null = null;

export function getVaultAuthSignal(uid: string): AbortSignal | undefined {
  return activeVaultAuth?.uid === uid ? activeVaultAuth.controller.signal : undefined;
}

export function endVaultAuthSession(uid: string): () => void {
  const scope = activeVaultAuth?.uid === uid ? activeVaultAuth : null;
  scope?.controller.abort();
  try { clearVaultSession(uid); } catch { /* Browser storage may be unavailable. */ }

  // A failed sign-out allows a fresh unlock without reviving old work.
  return () => {
    if (scope && activeVaultAuth === scope) {
      activeVaultAuth = { uid, controller: new AbortController() };
    }
  };
}

export function observeVaultAuthUser(uid: string | null): void {
  if ((activeVaultAuth?.uid ?? null) === uid) return;
  if (activeVaultAuth) endVaultAuthSession(activeVaultAuth.uid);
  activeVaultAuth = uid ? { uid, controller: new AbortController() } : null;
}
