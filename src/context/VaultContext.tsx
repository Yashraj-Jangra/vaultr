"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useLayoutEffect,
  useCallback,
  useRef,
} from "react";
import { useCrypto, deriveKey } from "@/hooks/useCrypto";
import { useAuth } from "@/hooks/useAuth";
import { resolveKdfParams, type KdfParams } from "@vaultr/core";
import {
  saveVaultSession,
  loadVaultSession,
  clearVaultSession,
  refreshVaultSession,
  getVaultAuthSignal,
} from "@/hooks/useVaultSession";

// ─── Types ────────────────────────────────────────────────────────────────────

export type Template = "login" | "card" | "address" | "profile" | "note";

export interface VaultItem {
  id: string;
  name: string;
  encryptedBlob: string;
  domain?: string;
  folder?: string;
  template?: Template;
  createdAt?: string;
  updatedAt?: string;
  lastAccessedAt?: string;
  favorite?: boolean;
  hasTotp?: boolean;
  isPasskey?: boolean;
  tags?: string[];
  deletedAt?: string | null;
}

export interface VaultContextValue {
  items: VaultItem[];
  cryptoKey: CryptoKey | null;
  isLocked: boolean;
  isLoading: boolean;
  unlockError: string;
  searchQuery: string;
  /** Effective PBKDF2 key derivation parameters for the authenticated user. */
  kdfParams: KdfParams;
  /** Auto-lock timeout in minutes. 0 = disabled. Default: 15. */
  autoLockMinutes: number;
  ensureKdfParams: () => Promise<KdfParams>;
  unlock: (masterPassword: string) => Promise<void>;
  applyRotatedKey: (
    newKey: CryptoKey,
    nextKdf?: { iterations?: number; salt?: string | null },
    reEncryptedItems?: Array<{ id: string; encryptedBlob: string }>
  ) => Promise<void>;
  lock: () => void;
  setAutoLockMinutes: (minutes: number) => void;
  saveItem: (item: Omit<VaultItem, "id" | "createdAt" | "lastAccessedAt"> & { encryptedBlob: string }) => Promise<any>;
  updateItem: (id: string, payload: Partial<VaultItem>) => Promise<void>;
  deleteItem: (id: string) => Promise<void>;
  hardDeleteItem: (id: string) => Promise<void>;
  restoreItem: (id: string) => Promise<void>;
  toggleFavorite: (id: string, currentStatus: boolean) => Promise<void>;
  decryptItem: (blob: string) => Promise<string>;
  encryptData: (data: string) => Promise<string>;
  setSearchQuery: (q: string) => void;
  isNewEntryOpen: boolean;
  setIsNewEntryOpen: (val: boolean) => void;
  folders: string[];
  filteredItems: VaultItem[];
  /** Bulk action on multiple items via a single API call. Returns number of updated items. */
  batchAction: (action: "trash" | "restore" | "favorite" | "unfavorite" | "move" | "purge", ids: string[], payload?: string) => Promise<number>;
  /** Permanently delete all items currently in trash. */
  emptyTrash: () => Promise<number>;
  /** Add a folder (and its ancestors) to custom persisted folders list. Returns canonical path. */
  addCustomFolder: (folderPath: string) => Promise<string>;
  /** Rename a folder across all items that have it. Returns canonical destination path. */
  renameFolder: (from: string, to: string) => Promise<string>;
  /** Delete a folder — move items to uncategorized (default) or trash. */
  deleteFolder: (name: string, disposition?: "uncategorize" | "trash") => Promise<void>;
  /** Re-fetch items from server */
  fetchItems: (force?: boolean) => Promise<VaultItem[]>;
  /** Alias for fetchItems */
  refreshItems: (force?: boolean) => Promise<VaultItem[]>;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const DEFAULT_AUTO_LOCK_MINUTES = 15;
const AUTO_LOCK_PREF_KEY = "vaultr_autolock_min";

// ─── DB row → VaultItem normalizer ────────────────────────────────────────────
// Postgres returns snake_case; our interface uses camelCase

function rowToItem(row: Record<string, unknown>): VaultItem {
  const createdAt = row.created_at ?? row.createdAt;
  const updatedAt = row.updated_at ?? row.updatedAt;
  const lastAccessedAt = row.last_accessed_at ?? row.lastAccessedAt;
  const deletedAt = row.deleted_at ?? row.deletedAt;

  return {
    id: row.id as string,
    name: row.name as string,
    encryptedBlob: (row.encrypted_blob ?? row.encryptedBlob) as string,
    domain: (row.domain ?? undefined) as string | undefined,
    folder: (row.folder ?? undefined) as string | undefined,
    template: (row.template ?? "login") as Template,
    createdAt: createdAt ? new Date(createdAt as string | Date).toISOString() : undefined,
    updatedAt: updatedAt ? new Date(updatedAt as string | Date).toISOString() : undefined,
    lastAccessedAt: lastAccessedAt ? new Date(lastAccessedAt as string | Date).toISOString() : undefined,
    favorite: (row.favorite ?? false) as boolean,
    hasTotp: (row.has_totp ?? row.hasTotp ?? false) as boolean,
    isPasskey: ((row.tags as string[])?.includes("passkey") || (row.is_passkey ?? row.isPasskey ?? false)) as boolean,
    tags: (row.tags ?? []) as string[],
    deletedAt: deletedAt ? new Date(deletedAt as string | Date).toISOString() : null,
  };
}

// ─── API helpers ──────────────────────────────────────────────────────────────

async function apiFetch(path: string, init?: RequestInit) {
  const res = await fetch(path, { credentials: "include", ...init });
  if (!res.ok) {
    let errorMsg = `${path} → ${res.status}`;
    try {
      const errData = await res.json();
      if (errData && errData.error) errorMsg = errData.error;
    } catch { }
    throw new Error(errorMsg);
  }
  return res.json();
}

// ─── Context ──────────────────────────────────────────────────────────────────

const VaultContext = createContext<VaultContextValue | null>(null);

export function VaultProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { encrypt, decrypt } = useCrypto();

  const [items, setItems] = useState<VaultItem[]>([]);
  const [vaultKey, setVaultKey] = useState<{
    key: CryptoKey;
    uid: string;
    signal: AbortSignal;
    kdf: KdfParams;
    fromSession?: boolean;
  } | null>(null);
  const cryptoKey = vaultKey && vaultKey.uid === user?.id && !vaultKey.signal.aborted ? vaultKey.key : null;
  const [isLoading, setIsLoading] = useState(true);
  const [isRestoring, setIsRestoring] = useState(true);
  const [unlockError, setUnlockError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [isNewEntryOpen, setIsNewEntryOpen] = useState(false);
  const [autoLockMinutes, setAutoLockMinutesState] = useState(DEFAULT_AUTO_LOCK_MINUTES);
  const [kdfState, setKdfState] = useState<{
    uid: string | null;
    status: "idle" | "loading" | "loaded" | "error";
    profile: { kdfIterations?: number | null; kdfSalt?: string | null } | null;
  }>({ uid: null, status: "idle", profile: null });
  const kdfGenRef = useRef(0);
  const kdfStateRef = useRef(kdfState);
  kdfStateRef.current = kdfState;

  const sseRef = useRef<EventSource | null>(null);
  const CUSTOM_FOLDERS_KEY = user?.id ? `vaultr_custom_folders_${user.id}` : null;

  useEffect(() => {
    const uid = user?.id ?? null;
    if (!uid) {
      kdfGenRef.current++;
      setKdfState({ uid: null, status: "idle", profile: null });
      return;
    }
    const reqGen = ++kdfGenRef.current;
    let cancelled = false;
    setKdfState((prev) =>
      prev.uid === uid && prev.status === "loaded"
        ? prev
        : { uid, status: "loading", profile: null }
    );
    fetch("/api/vault/profile", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`profile ${res.status}`))))
      .then((data) => {
        if (cancelled || kdfGenRef.current !== reqGen) return;
        const loadedProfile = {
          kdfIterations: data.kdfIterations ?? null,
          kdfSalt: data.kdfSalt ?? null,
        };
        setKdfState({
          uid,
          status: "loaded",
          profile: loadedProfile,
        });
        // Reject a restored session key if live profile parameters changed on another device
        const liveKdf = resolveKdfParams(uid, loadedProfile);
        setVaultKey((prev) => {
          if (
            prev &&
            prev.uid === uid &&
            prev.fromSession &&
            (prev.kdf.iterations !== liveKdf.iterations || prev.kdf.salt !== liveKdf.salt)
          ) {
            void clearVaultSession(uid);
            return null;
          }
          return prev;
        });
      })
      .catch(() => {
        if (cancelled || kdfGenRef.current !== reqGen) return;
        setKdfState((prev) =>
          prev.uid === uid && prev.status === "loaded"
            ? prev
            : { uid, status: "error", profile: null }
        );
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const kdfParams = resolveKdfParams(user?.id || "", kdfState.uid === user?.id ? kdfState.profile : null);

  const ensureKdfParams = useCallback(async (): Promise<KdfParams> => {
    const uid = user?.id;
    if (!uid) {
      throw new Error("You must be signed in to access vault key parameters.");
    }
    const snap = kdfStateRef.current;
    if (snap.uid === uid && snap.status === "loaded" && snap.profile) {
      return resolveKdfParams(uid, snap.profile);
    }
    const reqGen = ++kdfGenRef.current;
    const res = await fetch("/api/vault/profile", { credentials: "include" });
    if (!res.ok) {
      throw new Error("Could not load vault security parameters. Check your connection and try again.");
    }
    const data = await res.json();
    const profile = {
      kdfIterations: data.kdfIterations ?? null,
      kdfSalt: data.kdfSalt ?? null,
    };
    if (kdfGenRef.current === reqGen) {
      setKdfState({ uid, status: "loaded", profile });
    }
    return resolveKdfParams(uid, profile);
  }, [user?.id]);

  // ── Load auto-lock preference from localStorage (per-user)
  useEffect(() => {
    if (!user?.id) return;
    try {
      const stored = localStorage.getItem(`${AUTO_LOCK_PREF_KEY}_${user.id}`);
      if (stored !== null) setAutoLockMinutesState(Number(stored));
    } catch { /* ignore */ }
  }, [user?.id]);

  const setAutoLockMinutes = useCallback((minutes: number) => {
    setAutoLockMinutesState(minutes);
    if (user?.id) {
      try { localStorage.setItem(`${AUTO_LOCK_PREF_KEY}_${user.id}`, String(minutes)); }
      catch { /* ignore */ }
    }
  }, [user?.id]);

  const lastFetchTimeRef = useRef(0);
  const fetchingRef = useRef(false);
  const fetchSeqRef = useRef(0);
  const lastCommittedFetchSeqRef = useRef(0);
  const folderOpSeqRef = useRef(0);
  const folderOpChainRef = useRef<Promise<unknown>>(Promise.resolve());
  const itemsRef = useRef<VaultItem[]>([]);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const FOLDER_OP_TIMEOUT_MS = 15_000;

  const enqueueFolderOp = useCallback(<T,>(
    uid: string,
    op: (signal: AbortSignal) => Promise<T>
  ): Promise<T> => {
    const authSignal = getVaultAuthSignal(uid);
    if (!authSignal || authSignal.aborted) {
      return Promise.reject(new DOMException("Auth session changed.", "AbortError"));
    }
    const invoke = async () => {
      if (authSignal.aborted) {
        throw new DOMException("Auth session changed.", "AbortError");
      }
      const controller = new AbortController();
      const onAuthAbort = () => controller.abort();
      authSignal.addEventListener("abort", onAuthAbort, { once: true });
      const timer = setTimeout(() => controller.abort(), FOLDER_OP_TIMEOUT_MS);
      try {
        return await op(controller.signal);
      } finally {
        clearTimeout(timer);
        authSignal.removeEventListener("abort", onAuthAbort);
      }
    };
    const run = folderOpChainRef.current.then(invoke, invoke);
    folderOpChainRef.current = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }, []);

  // ── Fetch vault items from REST API
  const fetchItems = useCallback(async (force = false): Promise<VaultItem[]> => {
    if (!user?.id) return [];
    const now = Date.now();
    if (!force && (fetchingRef.current || now - lastFetchTimeRef.current < 1000)) {
      return itemsRef.current;
    }
    const reqId = ++fetchSeqRef.current;
    const folderSeq = folderOpSeqRef.current;
    fetchingRef.current = true;
    lastFetchTimeRef.current = now;
    try {
      const data = await apiFetch("/api/vault/items");
      // Only discard this snapshot if a newer fetch already succeeded and committed
      // (or effect cleanup invalidated the session), so a failed newer fetch cannot
      // leave the vault empty.
      if (reqId < lastCommittedFetchSeqRef.current) {
        return itemsRef.current;
      }
      lastCommittedFetchSeqRef.current = reqId;
      const list: VaultItem[] = (data.items ?? [])
        .map(rowToItem)
        .sort((a: VaultItem, b: VaultItem) =>
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
        );
      itemsRef.current = list;
      setItems(list);

      // Sync server folders (including custom empty folders)
      try {
        const folderData = await apiFetch("/api/vault/folders");
        if (reqId < lastCommittedFetchSeqRef.current || folderSeq !== folderOpSeqRef.current) {
          return list;
        }
        if (folderData && Array.isArray(folderData.folders)) {
          const serverFolders = folderData.folders
            .map((f: any) => (typeof f === "string" ? f : f?.name || f?.path || ""))
            .filter(Boolean);
          setCustomFolders((prev) => {
            const merged = Array.from(new Set([...prev, ...serverFolders])).sort();
            if (CUSTOM_FOLDERS_KEY) {
              try { localStorage.setItem(CUSTOM_FOLDERS_KEY, JSON.stringify(merged)); } catch { }
            }
            return merged;
          });
        }
      } catch { }
      return list;
    } catch (err) {
      console.error("[VaultContext] fetchItems error", err);
      return itemsRef.current;
    } finally {
      if (reqId === fetchSeqRef.current) {
        fetchingRef.current = false;
        setIsLoading(false);
      }
    }
  }, [user?.id, CUSTOM_FOLDERS_KEY]);

  // ── Subscribe to SSE for real-time updates
  useEffect(() => {
    if (!user?.id) {
      setIsLoading(false);
      return;
    }

    // Initial fetch (forced so a superseded in-flight fetch during user switch cannot stall loading)
    fetchItems(true);

    // SSE stream with turnover resilience
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    function connectSSE() {
      es = new EventSource("/api/vault/stream", { withCredentials: true });
      sseRef.current = es;

      es.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data);
          if (msg.type === "connected" || msg.type === "vault_changed") {
            fetchItems(true);
          } else if (msg.type === "stream_timeout") {
            // Connection expired on server after max TTL — close and reconnect with jitter
            es?.close();
            const jitter = 1000 + Math.random() * 2000;
            reconnectTimer = setTimeout(connectSSE, jitter);
          }
        } catch { /* ignore malformed messages */ }
      };

      es.onerror = () => {
        // EventSource auto-reconnects on dropped connections
      };
    }

    connectSSE();

    return () => {
      const invalidatedSeq = ++fetchSeqRef.current;
      lastCommittedFetchSeqRef.current = invalidatedSeq;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      es?.close();
      sseRef.current = null;
    };
  }, [user?.id, fetchItems]);

  // ── Session restore
  useEffect(() => {
    const uid = user?.id;
    const signal = uid ? getVaultAuthSignal(uid) : undefined;
    if (!uid || !signal || signal.aborted) {
      setIsRestoring(false);
      return;
    }

    let cancelled = false;
    setIsRestoring(true);
    (async () => {
      let expectedKdfGen = kdfGenRef.current;
      try {
        const session = await loadVaultSession(uid, autoLockMinutes);
        if (!session || cancelled || signal.aborted) return;

        // Verify saved session KDF parameters match live server profile before exposing the key
        let serverProfile: { kdfIterations?: number | null; kdfSalt?: string | null } | null = null;
        expectedKdfGen = kdfGenRef.current;
        const snap = kdfStateRef.current;
        if (snap.uid === uid && snap.status === "loaded" && snap.profile) {
          serverProfile = snap.profile;
        } else {
          const restoreGen = ++kdfGenRef.current;
          expectedKdfGen = restoreGen;
          try {
            const profRes = await fetch("/api/vault/profile", { credentials: "include" });
            if (profRes.ok) {
              const profData = await profRes.json();
              serverProfile = {
                kdfIterations: profData.kdfIterations ?? null,
                kdfSalt: profData.kdfSalt ?? null,
              };
              if (!cancelled && !signal.aborted && kdfGenRef.current === restoreGen) {
                setKdfState({ uid, status: "loaded", profile: serverProfile });
              }
            }
          } catch {
            // Cannot verify against server right now; reject restoration cleanly
          }
        }

        if (cancelled || signal.aborted || kdfGenRef.current !== expectedKdfGen) return;
        if (!serverProfile || session.kdfIterations === undefined) {
          await clearVaultSession(uid);
          return;
        }

        const savedKdf = resolveKdfParams(uid, {
          kdfIterations: session.kdfIterations ?? null,
          kdfSalt: session.kdfSalt ?? null,
        });
        const liveKdf = resolveKdfParams(uid, serverProfile);
        if (savedKdf.iterations !== liveKdf.iterations || savedKdf.salt !== liveKdf.salt) {
          await clearVaultSession(uid);
          return;
        }

        setVaultKey({ key: session.cryptoKey, uid, signal, kdf: liveKdf, fromSession: true });
      } catch {
        if (!cancelled && !signal.aborted && kdfGenRef.current === expectedKdfGen) {
          await clearVaultSession(uid);
        }
      } finally {
        if (!cancelled) setIsRestoring(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // ── Auto-lock idle timer
  const lockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const warnTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (lockTimerRef.current) clearTimeout(lockTimerRef.current);
    if (warnTimerRef.current) clearTimeout(warnTimerRef.current);
  }, []);

  const resetIdleTimer = useCallback(() => {
    if (!cryptoKey || !user?.id) return;
    if (autoLockMinutes === 0) return;
    clearTimers();
    refreshVaultSession(user.id);
    const lockMs = autoLockMinutes * 60 * 1000;
    lockTimerRef.current = setTimeout(() => {
      setVaultKey(null);
      if (user?.id) clearVaultSession(user.id);
      setIsNewEntryOpen(false);
    }, lockMs);
  }, [cryptoKey, user?.id, autoLockMinutes, clearTimers]);

  useEffect(() => {
    if (!cryptoKey || autoLockMinutes === 0) { clearTimers(); return; }
    resetIdleTimer();
    const ACTIVITY_EVENTS = ["mousemove", "mousedown", "keydown", "touchstart", "scroll", "click"] as const;
    let lastActivity = 0;
    const handleActivity = () => {
      const now = Date.now();
      if (now - lastActivity < 2000) return;
      lastActivity = now;
      resetIdleTimer();
    };
    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, handleActivity, { passive: true }));
    return () => {
      ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, handleActivity));
      clearTimers();
    };
  }, [cryptoKey, autoLockMinutes, resetIdleTimer, clearTimers]);

  // Drop the key and its timers immediately when auth invalidates this scope.
  useLayoutEffect(() => {
    if (!vaultKey) return;
    const { signal } = vaultKey;
    const clearKey = () => {
      setVaultKey(null);
      clearTimers();
      setIsNewEntryOpen(false);
    };
    if (signal.aborted) {
      clearKey();
      return;
    }
    signal.addEventListener("abort", clearKey, { once: true });
    return () => signal.removeEventListener("abort", clearKey);
  }, [vaultKey, clearTimers]);

  const unlock = useCallback(async (masterPassword: string): Promise<void> => {
    if (!user?.id) return;
    const signal = getVaultAuthSignal(user.id);
    if (!signal || signal.aborted) return;
    setUnlockError("");

    // Resolve current server KDF parameters cleanly; never fall back to legacy defaults if unknown
    const unlockGen = ++kdfGenRef.current;
    const snap = kdfStateRef.current;
    let latestProfile: { kdfIterations?: number | null; kdfSalt?: string | null } | null =
      snap.uid === user.id && snap.status === "loaded" ? snap.profile : null;

    try {
      const profRes = await fetch("/api/vault/profile", { credentials: "include" });
      if (profRes.ok) {
        const profData = await profRes.json();
        latestProfile = {
          kdfIterations: profData.kdfIterations ?? null,
          kdfSalt: profData.kdfSalt ?? null,
        };
        if (!signal.aborted && kdfGenRef.current === unlockGen) {
          setKdfState({ uid: user.id, status: "loaded", profile: latestProfile });
        }
      }
    } catch {
      // Offline / network error: allow only if an authoritative profile for this user was already loaded
    }

    if (signal.aborted) return;
    if (!latestProfile) {
      const msg = "Could not load vault security parameters. Check your connection and try again.";
      setUnlockError(msg);
      throw new Error(msg);
    }

    const effectiveKdf = resolveKdfParams(user.id, latestProfile);
    const key = await deriveKey(masterPassword, effectiveKdf.salt, effectiveKdf.iterations);
    if (signal.aborted) return;

    // Test key validity against available vault items
    let testItems = items;
    if (testItems.length === 0) {
      try {
        const data = await apiFetch("/api/vault/items");
        if (signal.aborted) return;
        if (data?.items && Array.isArray(data.items)) {
          testItems = data.items.map(rowToItem);
          setItems(testItems);
        }
      } catch { /* ignore fetch failure */ }
    }

    const testItem = testItems.find((i) => !!i.encryptedBlob);
    if (testItem) {
      try {
        await decrypt(key, testItem.encryptedBlob);
      } catch (err) {
        if (signal.aborted) return;
        const msg = "Incorrect master password.";
        setUnlockError(msg);
        throw new Error(msg);
      }
    }

    if (signal.aborted) return;
    setVaultKey({ key, uid: user.id, signal, kdf: effectiveKdf });
    await saveVaultSession(user.id, key, {
      signal,
      timeoutMinutes: autoLockMinutes,
      kdfIterations: effectiveKdf.iterations,
      kdfSalt: effectiveKdf.salt,
    });
  }, [user, items, decrypt, autoLockMinutes]);

  const applyRotatedKey = useCallback(async (
    newKey: CryptoKey,
    nextKdf?: { iterations?: number; salt?: string | null },
    reEncryptedItems?: Array<{ id: string; encryptedBlob: string }>
  ): Promise<void> => {
    if (!user?.id) return;
    const signal = getVaultAuthSignal(user.id);
    if (!signal || signal.aborted) return;
    // Invalidate any earlier in-flight profile fetch so stale KDF params cannot overwrite rotated ones
    kdfGenRef.current++;

    const nextProfile = nextKdf
      ? {
          kdfIterations: nextKdf.iterations ?? null,
          kdfSalt: nextKdf.salt ?? null,
        }
      : null;
    if (nextProfile) {
      setKdfState({ uid: user.id, status: "loaded", profile: nextProfile });
    }
    if (reEncryptedItems && reEncryptedItems.length > 0) {
      const updatedMap = new Map(reEncryptedItems.map((entry) => [entry.id, entry.encryptedBlob]));
      setItems((prev) =>
        prev.map((item) =>
          updatedMap.has(item.id) ? { ...item, encryptedBlob: updatedMap.get(item.id)! } : item
        )
      );
    }

    const activeSnap = kdfStateRef.current;
    const resolvedKdf = resolveKdfParams(
      user.id,
      nextProfile ?? (activeSnap.uid === user.id ? activeSnap.profile : null)
    );
    setVaultKey({ key: newKey, uid: user.id, signal, kdf: resolvedKdf });
    await saveVaultSession(user.id, newKey, {
      signal,
      timeoutMinutes: autoLockMinutes,
      kdfIterations: resolvedKdf.iterations,
      kdfSalt: resolvedKdf.salt,
    });
  }, [user?.id, autoLockMinutes]);

  const lock = useCallback(() => {
    setVaultKey(null);
    if (user?.id) void clearVaultSession(user.id);
    clearTimers();
    setIsNewEntryOpen(false);
  }, [user?.id, clearTimers]);

  const saveItem = useCallback(async (
    item: Omit<VaultItem, "id" | "createdAt" | "lastAccessedAt">
  ) => {
    if (!user?.id) return;
    const res = await apiFetch("/api/vault/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(item),
    });
    fetchItems();
    return res.item;
  }, [user, fetchItems]);

  const updateItem = useCallback(async (id: string, payload: Partial<VaultItem>) => {
    if (!user?.id) return;
    await apiFetch(`/api/vault/items/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, updatedAt: new Date().toISOString() }),
    });
    fetchItems();
  }, [user, fetchItems]);

  const deleteItem = useCallback(async (id: string) => {
    if (!user?.id) return;
    const now = new Date().toISOString();
    // ⚡ Instant optimistic update
    setItems(prev => prev.map(i => i.id === id ? { ...i, deletedAt: now } : i));
    try {
      await apiFetch(`/api/vault/items/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deletedAt: now }),
      });
    } catch {
      fetchItems();
    }
  }, [user, fetchItems]);

  const hardDeleteItem = useCallback(async (id: string) => {
    if (!user?.id) return;
    // ⚡ Instant optimistic update
    setItems(prev => prev.filter(i => i.id !== id));
    try {
      await apiFetch(`/api/vault/items/${id}`, { method: "DELETE" });
    } catch {
      fetchItems();
    }
  }, [user, fetchItems]);

  const restoreItem = useCallback(async (id: string) => {
    if (!user?.id) return;
    // ⚡ Instant optimistic update
    setItems(prev => prev.map(i => i.id === id ? { ...i, deletedAt: null } : i));
    try {
      await apiFetch(`/api/vault/items/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deletedAt: null }),
      });
    } catch {
      fetchItems();
    }
  }, [user, fetchItems]);

  const toggleFavorite = useCallback(async (id: string, favorite: boolean) => {
    if (!user?.id) return;
    // ⚡ Instant optimistic update
    setItems(prev => prev.map(i => i.id === id ? { ...i, favorite } : i));
    try {
      await apiFetch(`/api/vault/items/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ favorite }),
      });
    } catch {
      fetchItems();
    }
  }, [user, fetchItems]);

  const batchAction = useCallback(async (
    action: "trash" | "restore" | "favorite" | "unfavorite" | "move" | "purge",
    ids: string[],
    payload?: string
  ): Promise<number> => {
    if (!user?.id || ids.length === 0) return 0;
    const idSet = new Set(ids);

    // ⚡ Instant optimistic UI state update
    setItems((prev) => {
      if (action === "purge") {
        return prev.filter((i) => !idSet.has(i.id));
      }
      return prev.map((i) => {
        if (!idSet.has(i.id)) return i;
        if (action === "trash") return { ...i, deletedAt: new Date().toISOString() };
        if (action === "restore") return { ...i, deletedAt: null };
        if (action === "favorite") return { ...i, favorite: true };
        if (action === "unfavorite") return { ...i, favorite: false };
        if (action === "move") return { ...i, folder: payload || undefined };
        return i;
      });
    });

    try {
      const res = await apiFetch("/api/vault/items/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ids, payload: payload || undefined }),
      });
      fetchItems();
      return res.updated ?? 0;
    } catch (err) {
      fetchItems();
      throw err;
    }
  }, [user, fetchItems]);

  const emptyTrash = useCallback(async (): Promise<number> => {
    if (!user?.id) return 0;
    // Force refresh and filter the returned array directly (avoids stale React closure)
    const freshItems = await fetchItems(true);
    const trashItems = freshItems.filter(i => !!i.deletedAt);
    if (trashItems.length === 0) return 0;
    const ids = trashItems.map(i => i.id);
    const count = await batchAction("purge", ids);
    return count;
  }, [user, batchAction, fetchItems]);

  // ── Custom / empty folders state (persisted per user)
  const [customFolders, setCustomFolders] = useState<string[]>(() => {
    if (typeof window === "undefined" || !user?.id) return [];
    try {
      const stored = localStorage.getItem(`vaultr_custom_folders_${user.id}`);
      if (stored) return JSON.parse(stored);
    } catch { /* ignore */ }
    return [];
  });

  // Keep customFolders synced when user changes
  useEffect(() => {
    if (!user?.id) {
      setCustomFolders([]);
      return;
    }
    try {
      const stored = localStorage.getItem(`vaultr_custom_folders_${user.id}`);
      if (stored) setCustomFolders(JSON.parse(stored));
    } catch { /* ignore */ }
  }, [user?.id]);

  const toUniqueSortedFolders = (raw: unknown): string[] => {
    const arr = Array.isArray(raw) ? raw : [];
    const strings = arr.filter((f): f is string => typeof f === "string" && Boolean(f));
    return Array.from(new Set<string>(strings)).sort();
  };

  const addCustomFolder = useCallback(async (folderPath: string): Promise<string> => {
    const trimmed = folderPath.trim();
    const uid = user?.id;
    if (!trimmed || !uid) return "";

    return enqueueFolderOp(uid, async (signal) => {
      folderOpSeqRef.current += 1;
      const res = await apiFetch("/api/vault/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
        signal,
      });
      if (signal.aborted) {
        throw new DOMException("Auth session changed.", "AbortError");
      }

      const canonicalFolder =
        typeof res?.folder === "string" && res.folder.trim()
          ? res.folder.trim()
          : trimmed.split("/").map((s) => s.trim()).filter(Boolean).join("/");

      setCustomFolders((prev) => {
        if (signal.aborted) return prev;
        const set = new Set<string>(prev);
        if (Array.isArray(res?.customFolders)) {
          for (const f of toUniqueSortedFolders(res.customFolders)) {
            set.add(f);
          }
        }
        const segs = canonicalFolder.split("/").filter(Boolean);
        for (let i = 1; i <= segs.length; i++) {
          set.add(segs.slice(0, i).join("/"));
        }
        const next = Array.from(set).sort();
        if (CUSTOM_FOLDERS_KEY) {
          try { localStorage.setItem(CUSTOM_FOLDERS_KEY, JSON.stringify(next)); }
          catch { /* ignore */ }
        }
        return next;
      });

      return canonicalFolder;
    });
  }, [user?.id, CUSTOM_FOLDERS_KEY, enqueueFolderOp]);

  const renameFolder = useCallback(async (from: string, to: string): Promise<string> => {
    const normTo = to.split("/").map((s) => s.trim()).filter(Boolean).join("/");
    const uid = user?.id;
    if (!uid || !from || !normTo || from === normTo) return normTo;

    return enqueueFolderOp(uid, async (signal) => {
      folderOpSeqRef.current += 1;
      const res = await apiFetch("/api/vault/folders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: normTo }),
        signal,
      });
      if (signal.aborted) {
        throw new DOMException("Auth session changed.", "AbortError");
      }

      const canonicalTo =
        typeof res?.to === "string" && res.to.trim() ? res.to.trim() : normTo;

      // Preserve locally retained imported folders while applying the rename and server list.
      setCustomFolders((prev) => {
        if (signal.aborted) return prev;
        const fromPrefix = `${from}/`;
        const renamedLocal = prev.map((f) => {
          if (f === from) return canonicalTo;
          if (f.startsWith(fromPrefix)) return `${canonicalTo}/${f.slice(fromPrefix.length)}`;
          return f;
        });
        const merged = Array.isArray(res?.customFolders)
          ? [...renamedLocal, ...toUniqueSortedFolders(res.customFolders)]
          : renamedLocal;
        const unique = Array.from(new Set<string>(merged)).sort();
        if (CUSTOM_FOLDERS_KEY) {
          try { localStorage.setItem(CUSTOM_FOLDERS_KEY, JSON.stringify(unique)); }
          catch { /* ignore */ }
        }
        return unique;
      });

      fetchItems(true);
      return canonicalTo;
    });
  }, [user?.id, fetchItems, CUSTOM_FOLDERS_KEY, enqueueFolderOp]);

  const deleteFolder = useCallback(async (name: string, disposition: "uncategorize" | "trash" = "uncategorize") => {
    const uid = user?.id;
    if (!uid) return;

    return enqueueFolderOp(uid, async (signal) => {
      folderOpSeqRef.current += 1;
      const res = await apiFetch("/api/vault/folders", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, disposition }),
        signal,
      });
      if (signal.aborted) {
        throw new DOMException("Auth session changed.", "AbortError");
      }

      // Remove deleted folder/subfolders while preserving unrelated locally retained folders.
      setCustomFolders((prev) => {
        if (signal.aborted) return prev;
        const filteredLocal = prev.filter((f) => f !== name && !f.startsWith(`${name}/`));
        const merged = Array.isArray(res?.customFolders)
          ? [...filteredLocal, ...toUniqueSortedFolders(res.customFolders)]
          : filteredLocal;
        const next = Array.from(new Set<string>(merged)).sort();
        if (CUSTOM_FOLDERS_KEY) {
          try { localStorage.setItem(CUSTOM_FOLDERS_KEY, JSON.stringify(next)); }
          catch { /* ignore */ }
        }
        return next;
      });

      fetchItems(true);
    });
  }, [user?.id, fetchItems, CUSTOM_FOLDERS_KEY, enqueueFolderOp]);

  const decryptItem = useCallback(async (blob: string): Promise<string> => {
    if (!cryptoKey) throw new Error("Vault is locked");
    return decrypt(cryptoKey, blob);
  }, [cryptoKey, decrypt]);

  const encryptData = useCallback(async (data: string): Promise<string> => {
    if (!cryptoKey) throw new Error("Vault is locked");
    return encrypt(cryptoKey, data);
  }, [cryptoKey, encrypt]);

  // ── Derived state
  const folders = Array.from(
    new Set([
      ...(items.map((i) => i.folder).filter(Boolean) as string[]),
      ...customFolders,
    ])
  ).sort();

  const filteredItems = searchQuery.trim()
    ? items.filter((item) => {
      const q = searchQuery.toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        item.folder?.toLowerCase().includes(q) ||
        item.domain?.toLowerCase().includes(q)
      );
    })
    : items;

  const effectiveIsLoading = Boolean(user?.id) ? (isLoading || isRestoring) : false;

  return (
    <VaultContext.Provider value={{
      items,
      cryptoKey,
      isLocked: !cryptoKey,
      isLoading: effectiveIsLoading,
      unlockError,
      searchQuery,
      kdfParams,
      ensureKdfParams,
      autoLockMinutes,
      unlock,
      applyRotatedKey,
      lock,
      setAutoLockMinutes,
      saveItem,
      updateItem,
      deleteItem,
      hardDeleteItem,
      restoreItem,
      toggleFavorite,
      batchAction,
      emptyTrash,
      addCustomFolder,
      renameFolder,
      deleteFolder,
      decryptItem,
      encryptData,
      setSearchQuery,
      isNewEntryOpen,
      setIsNewEntryOpen,
      folders,
      filteredItems,
      fetchItems,
      refreshItems: fetchItems,
    }}>
      {children}
    </VaultContext.Provider>
  );
}

export function useVault() {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error("useVault must be used within VaultProvider");
  return ctx;
}
