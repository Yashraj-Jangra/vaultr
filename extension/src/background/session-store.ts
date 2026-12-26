/**
 * Extension MV3 IndexedDB + chrome.storage.session Key Store
 *
 * Persists a non-extractable WebCrypto AES-GCM CryptoKey across service-worker
 * idle restarts via IndexedDB, keyed by an ephemeral session token held in
 * chrome.storage.session. Plaintext master passwords are never stored.
 */

import { generateSecureId } from "@vaultr/core";

export interface ExtensionSessionMeta {
  sessionToken: string;
  userId: string;
  kdfIterations: number;
  kdfSalt: string | null;
  unlockVerifier: string;
  unlockedAt: number;
}

const SESSION_META_KEY = "vaultr_sw_session";
const LEGACY_PASSWORD_KEY = "vaultr_master_password";
const IDB_NAME = "vaultr_ext_session_keys";
const IDB_STORE = "keys";
const IDB_VERSION = 1;

function openExtSessionDb(): Promise<IDBDatabase | null> {
  if (typeof globalThis.indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = globalThis.indexedDB.open(IDB_NAME, IDB_VERSION);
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

async function putExtKey(cacheKey: string, cryptoKey: CryptoKey): Promise<boolean> {
  const db = await openExtSessionDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(cryptoKey, cacheKey);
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

async function getExtKey(cacheKey: string): Promise<CryptoKey | null> {
  const db = await openExtSessionDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(cacheKey);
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

async function clearAllExtKeys(): Promise<void> {
  const db = await openExtSessionDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).clear();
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

// Serialize session store mutations/cleanups so orphan key sweeps cannot race with saves
let sessionOpChain: Promise<unknown> = Promise.resolve();

function runSessionOp<T>(fn: () => Promise<T>): Promise<T> {
  const next = sessionOpChain.then(fn, fn);
  sessionOpChain = next.catch(() => {});
  return next;
}

export async function saveExtensionSessionKey(
  meta: Omit<ExtensionSessionMeta, "sessionToken" | "unlockedAt">,
  cryptoKey: CryptoKey
): Promise<void> {
  return runSessionOp(async () => {
    const sessionToken = generateSecureId();

    await clearAllExtKeys();
    const stored = await putExtKey(`${meta.userId}:${sessionToken}`, cryptoKey);
    await chrome.storage.session.remove([LEGACY_PASSWORD_KEY]);

    if (!stored) {
      await clearAllExtKeys();
      await chrome.storage.session.remove([SESSION_META_KEY]);
      return;
    }

    const fullMeta: ExtensionSessionMeta = {
      ...meta,
      sessionToken,
      unlockedAt: Date.now(),
    };
    await chrome.storage.session.set({ [SESSION_META_KEY]: fullMeta });
  });
}

export async function loadExtensionSessionKey(): Promise<{
  meta: ExtensionSessionMeta;
  cryptoKey: CryptoKey;
} | null> {
  return runSessionOp(async () => {
    try {
      const raw = await chrome.storage.session.get([SESSION_META_KEY, LEGACY_PASSWORD_KEY]);
      if (raw[LEGACY_PASSWORD_KEY]) {
        await chrome.storage.session.remove([LEGACY_PASSWORD_KEY]);
      }
      const meta = raw[SESSION_META_KEY] as ExtensionSessionMeta | undefined;
      if (!meta || !meta.sessionToken || !meta.userId) {
        await clearAllExtKeys();
        await chrome.storage.session.remove([SESSION_META_KEY]);
        return null;
      }

      const cryptoKey = await getExtKey(`${meta.userId}:${meta.sessionToken}`);
      if (!cryptoKey) {
        await clearAllExtKeys();
        await chrome.storage.session.remove([SESSION_META_KEY]);
        return null;
      }
      return { meta, cryptoKey };
    } catch {
      await clearAllExtKeys();
      try { await chrome.storage.session.remove([SESSION_META_KEY]); } catch {}
      return null;
    }
  });
}

export async function clearExtensionSessionKey(): Promise<void> {
  return runSessionOp(async () => {
    try {
      await chrome.storage.session.remove([SESSION_META_KEY, LEGACY_PASSWORD_KEY]);
    } catch {}
    await clearAllExtKeys();
  });
}
