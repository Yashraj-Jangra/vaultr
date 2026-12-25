"use client";

/**
 * useVaultSession
 *
 * Persists a non-extractable WebCrypto AES-GCM CryptoKey across same-tab page navigations
 * via IndexedDB structured cloning, bound to an ephemeral per-tab session token and
 * timestamp in sessionStorage (automatically wiped when the browser tab closes).
 *
 * Neither the plaintext master password nor raw key bytes are ever written to storage.
 */

const SESSION_KEY_PREFIX = "vaultr_session_";
const IDB_NAME = "vaultr_session_keys";
const IDB_STORE = "keys";
const IDB_VERSION = 1;

interface StoredSessionMeta {
  sessionId: string;
  unlockedAt: number;
}

export interface VaultSession {
  cryptoKey: CryptoKey;
  unlockedAt: number;
}

function sessionKey(uid: string): string {
  return `${SESSION_KEY_PREFIX}${uid}`;
}

function idbKey(uid: string, sessionId: string): string {
  return `${uid}:${sessionId}`;
}

function openSessionDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || typeof window.indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPutKey(storageKey: string, cryptoKey: CryptoKey): Promise<boolean> {
  const db = await openSessionDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(cryptoKey, storageKey);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

async function idbGetKey(storageKey: string): Promise<CryptoKey | null> {
  const db = await openSessionDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(storageKey);
      req.onsuccess = () => {
        const val = req.result;
        resolve(val && typeof val === "object" && "type" in val ? (val as CryptoKey) : null);
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onabort = () => db.close();
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function idbDeleteKeysForUser(uid: string): Promise<void> {
  const db = await openSessionDb();
  if (!db) return;
  const prefix = `${uid}:`;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      const store = tx.objectStore(IDB_STORE);
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          if (typeof cursor.key === "string" && cursor.key.startsWith(prefix)) {
            cursor.delete();
          }
          cursor.continue();
        }
      };
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

/** Persist the non-extractable unlock CryptoKey for the current browser tab session. */
export async function saveVaultSession(uid: string, cryptoKey: CryptoKey): Promise<void> {
  if (typeof window === "undefined") return;
  const sessionId =
    typeof window.crypto?.randomUUID === "function"
      ? window.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  await idbDeleteKeysForUser(uid);
  const saved = await idbPutKey(idbKey(uid, sessionId), cryptoKey);
  if (!saved) {
    sessionStorage.removeItem(sessionKey(uid));
    return;
  }

  const meta: StoredSessionMeta = {
    sessionId,
    unlockedAt: Date.now(),
  };
  sessionStorage.setItem(sessionKey(uid), JSON.stringify(meta));
}

/** Load and validate the session CryptoKey. Returns null if expired, missing, or closed. */
export async function loadVaultSession(
  uid: string,
  timeoutMinutes: number
): Promise<VaultSession | null> {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(sessionKey(uid));
    if (!raw) {
      void idbDeleteKeysForUser(uid);
      return null;
    }

    const meta = JSON.parse(raw) as Partial<StoredSessionMeta> & { masterPassword?: unknown };
    if (!meta || typeof meta.sessionId !== "string" || typeof meta.unlockedAt !== "number") {
      // Purge any legacy plaintext session object immediately
      await clearVaultSession(uid);
      return null;
    }

    // If timeout is 0, session never expires until tab closes
    if (timeoutMinutes > 0) {
      const ageMs = Date.now() - meta.unlockedAt;
      const maxMs = timeoutMinutes * 60 * 1000;
      if (ageMs > maxMs) {
        await clearVaultSession(uid);
        return null;
      }
    }

    const key = await idbGetKey(idbKey(uid, meta.sessionId));
    if (!key) {
      sessionStorage.removeItem(sessionKey(uid));
      return null;
    }

    return { cryptoKey: key, unlockedAt: meta.unlockedAt };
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
    const meta = JSON.parse(raw) as Partial<StoredSessionMeta>;
    if (!meta || typeof meta.sessionId !== "string") return;
    const updated: StoredSessionMeta = {
      sessionId: meta.sessionId,
      unlockedAt: now,
    };
    sessionStorage.setItem(sessionKey(uid), JSON.stringify(updated));
    lastRefreshTime = now;
  } catch {
    // ignore
  }
}

/** Remove the session token and wipe all stored CryptoKeys for this user immediately. */
export async function clearVaultSession(uid: string): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(sessionKey(uid));
  } catch {
    // ignore
  }
  await idbDeleteKeysForUser(uid);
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
  try {
    if (typeof window !== "undefined") sessionStorage.removeItem(sessionKey(uid));
    void idbDeleteKeysForUser(uid);
  } catch { /* Browser storage may be unavailable. */ }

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
