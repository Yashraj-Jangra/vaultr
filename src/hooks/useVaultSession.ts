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

import { generateSecureId } from "@vaultr/core";

const SESSION_KEY_PREFIX = "vaultr_session_";
const IDB_NAME = "vaultr_session_keys";
const IDB_STORE = "keys";
const IDB_VERSION = 1;

interface StoredSessionMeta {
  sessionId: string;
  unlockedAt: number;
  kdfIterations?: number | null;
  kdfSalt?: string | null;
}

export interface VaultSession {
  cryptoKey: CryptoKey;
  unlockedAt: number;
  kdfIterations?: number | null;
  kdfSalt?: string | null;
}

export interface SaveVaultSessionOptions {
  signal?: AbortSignal;
  timeoutMinutes?: number;
  kdfIterations?: number | null;
  kdfSalt?: string | null;
}

interface StoredIdbSessionRecord {
  cryptoKey: CryptoKey;
  lastActiveAt: number;
}

// Monotonic per-user epoch so pending saves cannot recreate a locked/superseded session
const sessionSaveEpochs = new Map<string, number>();

function bumpSessionEpoch(uid: string): number {
  const next = (sessionSaveEpochs.get(uid) ?? 0) + 1;
  sessionSaveEpochs.set(uid, next);
  return next;
}

function readStoredSessionMeta(uid: string): Partial<StoredSessionMeta> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(sessionKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSessionMeta>;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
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

async function idbPutKey(
  storageKey: string,
  cryptoKey: CryptoKey,
  lastActiveAt = Date.now()
): Promise<boolean> {
  const db = await openSessionDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      const record: StoredIdbSessionRecord = { cryptoKey, lastActiveAt };
      tx.objectStore(IDB_STORE).put(record, storageKey);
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

function isCryptoKeyLike(val: unknown): val is CryptoKey {
  return Boolean(val && typeof val === "object" && "type" in val);
}

function unwrapIdbRecord(val: unknown): StoredIdbSessionRecord | null {
  if (!val || typeof val !== "object") return null;
  if (isCryptoKeyLike(val)) {
    // Legacy bare CryptoKey without recorded timestamp
    return { cryptoKey: val, lastActiveAt: 0 };
  }
  const rec = val as Partial<StoredIdbSessionRecord>;
  if (isCryptoKeyLike(rec.cryptoKey) && typeof rec.lastActiveAt === "number") {
    return { cryptoKey: rec.cryptoKey, lastActiveAt: rec.lastActiveAt };
  }
  return null;
}

async function idbGetKey(storageKey: string): Promise<CryptoKey | null> {
  const db = await openSessionDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(storageKey);
      req.onsuccess = () => {
        const unwrapped = unwrapIdbRecord(req.result);
        resolve(unwrapped ? unwrapped.cryptoKey : null);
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

async function idbTouchKey(storageKey: string, now: number): Promise<void> {
  const db = await openSessionDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(storageKey);
      req.onsuccess = () => {
        const unwrapped = unwrapIdbRecord(req.result);
        if (unwrapped) {
          store.put({ cryptoKey: unwrapped.cryptoKey, lastActiveAt: now } satisfies StoredIdbSessionRecord, storageKey);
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

async function idbSweepExpiredKeysForUser(
  uid: string,
  timeoutMinutes: number,
  preserveStorageKey?: string
): Promise<void> {
  if (!(timeoutMinutes > 0)) return;
  const db = await openSessionDb();
  if (!db) return;
  const prefix = `${uid}:`;
  const maxMs = timeoutMinutes * 60 * 1000;
  const now = Date.now();
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      const store = tx.objectStore(IDB_STORE);
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          if (
            typeof cursor.key === "string" &&
            cursor.key.startsWith(prefix) &&
            cursor.key !== preserveStorageKey
          ) {
            const unwrapped = unwrapIdbRecord(cursor.value);
            if (!unwrapped || unwrapped.lastActiveAt === 0 || now - unwrapped.lastActiveAt > maxMs) {
              cursor.delete();
            }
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

async function idbDeleteKey(storageKey: string): Promise<void> {
  const db = await openSessionDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(storageKey);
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
export async function saveVaultSession(
  uid: string,
  cryptoKey: CryptoKey,
  options?: SaveVaultSessionOptions
): Promise<void> {
  if (typeof window === "undefined") return;
  if (options?.signal?.aborted) return;

  const epoch = bumpSessionEpoch(uid);
  const previousMeta = readStoredSessionMeta(uid);
  const sessionId = generateSecureId();
  const storageKey = idbKey(uid, sessionId);

  const previousStorageKey =
    typeof previousMeta?.sessionId === "string" && previousMeta.sessionId
      ? idbKey(uid, previousMeta.sessionId)
      : undefined;
  if (previousStorageKey) {
    await idbDeleteKey(previousStorageKey);
  }
  if (typeof options?.timeoutMinutes === "number" && options.timeoutMinutes > 0) {
    await idbSweepExpiredKeysForUser(uid, options.timeoutMinutes, storageKey);
  }

  if (options?.signal?.aborted || sessionSaveEpochs.get(uid) !== epoch) {
    return;
  }

  const now = Date.now();
  const saved = await idbPutKey(storageKey, cryptoKey, now);
  if (!saved) {
    if (sessionSaveEpochs.get(uid) === epoch) {
      try { sessionStorage.removeItem(sessionKey(uid)); } catch { /* ignore */ }
    }
    return;
  }

  if (options?.signal?.aborted || sessionSaveEpochs.get(uid) !== epoch) {
    await idbDeleteKey(storageKey);
    return;
  }

  const meta: StoredSessionMeta = {
    sessionId,
    unlockedAt: now,
    ...(options?.kdfIterations !== undefined ? { kdfIterations: options.kdfIterations } : {}),
    ...(options?.kdfSalt !== undefined ? { kdfSalt: options.kdfSalt } : {}),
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
      // Expire orphaned IndexedDB records independently of sessionStorage while preserving live sibling sessions.
      await idbSweepExpiredKeysForUser(uid, timeoutMinutes);
      return null;
    }

    const meta = JSON.parse(raw) as Partial<StoredSessionMeta> & { masterPassword?: unknown };
    if (!meta || typeof meta.sessionId !== "string" || typeof meta.unlockedAt !== "number") {
      // Purge only this tab's invalid session metadata and its referenced record
      sessionStorage.removeItem(sessionKey(uid));
      if (meta && typeof meta.sessionId === "string" && meta.sessionId) {
        await idbDeleteKey(idbKey(uid, meta.sessionId));
      }
      await idbSweepExpiredKeysForUser(uid, timeoutMinutes);
      return null;
    }

    // If timeout is 0, session never expires until tab closes
    if (timeoutMinutes > 0) {
      const ageMs = Date.now() - meta.unlockedAt;
      const maxMs = timeoutMinutes * 60 * 1000;
      if (ageMs > maxMs) {
        await clearVaultSession(uid);
        await idbSweepExpiredKeysForUser(uid, timeoutMinutes);
        return null;
      }
    }

    const activeStorageKey = idbKey(uid, meta.sessionId);
    await idbSweepExpiredKeysForUser(uid, timeoutMinutes, activeStorageKey);
    const key = await idbGetKey(activeStorageKey);
    if (!key) {
      sessionStorage.removeItem(sessionKey(uid));
      return null;
    }

    return {
      cryptoKey: key,
      unlockedAt: meta.unlockedAt,
      ...(meta.kdfIterations !== undefined ? { kdfIterations: meta.kdfIterations } : {}),
      ...(meta.kdfSalt !== undefined ? { kdfSalt: meta.kdfSalt } : {}),
    };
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
      ...meta,
      sessionId: meta.sessionId,
      unlockedAt: now,
    };
    sessionStorage.setItem(sessionKey(uid), JSON.stringify(updated));
    void idbTouchKey(idbKey(uid, meta.sessionId), now);
    lastRefreshTime = now;
  } catch {
    // ignore
  }
}

/** Remove the current tab's session token and wipe only its stored CryptoKey immediately. */
export async function clearVaultSession(uid: string): Promise<void> {
  if (typeof window === "undefined") return;
  bumpSessionEpoch(uid);
  const previousMeta = readStoredSessionMeta(uid);
  try {
    sessionStorage.removeItem(sessionKey(uid));
  } catch {
    // ignore
  }
  if (typeof previousMeta?.sessionId === "string" && previousMeta.sessionId) {
    await idbDeleteKey(idbKey(uid, previousMeta.sessionId));
  }
}

// Async vault work retains its original signal so it cannot restore
// credentials after the authenticated identity changes or signs out.
let activeVaultAuth: { uid: string; controller: AbortController } | null = null;

export function getVaultAuthSignal(uid: string): AbortSignal | undefined {
  return activeVaultAuth?.uid === uid ? activeVaultAuth.controller.signal : undefined;
}

export function endVaultAuthSession(uid: string): () => void {
  bumpSessionEpoch(uid);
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
