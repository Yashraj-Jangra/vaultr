/**
 * Mobile Offline Cache Service
 * Provides secure user-scoped storage for encrypted vault items in AsyncStorage.
 * In this architecture, writes require active internet connection, while the local cache
 * provides safe, read-only decrypted viewing when offline.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { VaultItem } from "@vaultr/core";

export interface OfflineKdfMeta {
  kdfIterations?: number | null;
  kdfSalt?: string | null;
}

export interface CachedVaultSnapshot {
  items: VaultItem[];
  kdf?: OfflineKdfMeta | null;
}

function getCacheKey(userId?: string | null): string {
  const safeId = userId && userId.trim() ? userId.trim() : "default";
  return `vaultr_offline_items_cache_v2_${safeId}`;
}

/** Save encrypted vault items paired with their KDF parameters to offline storage. */
export async function cacheVaultItems(
  items: VaultItem[],
  userId?: string | null,
  kdf?: OfflineKdfMeta | null
): Promise<void> {
  try {
    const key = getCacheKey(userId);
    const snapshot: CachedVaultSnapshot & { v: number } = {
      v: 2,
      items,
      ...(kdf
        ? {
            kdf: {
              kdfIterations: kdf.kdfIterations ?? null,
              kdfSalt: kdf.kdfSalt ?? null,
            },
          }
        : {}),
    };
    await AsyncStorage.setItem(key, JSON.stringify(snapshot));
  } catch (err) {
    console.error("[Offline Cache] Failed to cache items:", err);
  }
}

/** Load cached encrypted vault snapshot (items + paired KDF params) when offline. */
export async function getCachedVaultSnapshot(userId?: string | null): Promise<CachedVaultSnapshot> {
  try {
    const key = getCacheKey(userId);
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return { items: [], kdf: null };
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return { items: parsed, kdf: null };
    }
    if (parsed && Array.isArray(parsed.items)) {
      return { items: parsed.items, kdf: parsed.kdf ?? null };
    }
    return { items: [], kdf: null };
  } catch (err) {
    console.error("[Offline Cache] Failed to load cached items:", err);
    return { items: [], kdf: null };
  }
}

/** Load cached encrypted vault items when offline. */
export async function getCachedVaultItems(userId?: string | null): Promise<VaultItem[]> {
  const snap = await getCachedVaultSnapshot(userId);
  return snap.items;
}

/** Clear cached items on account logout. */
export async function clearCachedVaultItems(userId?: string | null): Promise<void> {
  try {
    const key = getCacheKey(userId);
    await AsyncStorage.removeItem(key);
  } catch (err) {
    console.error("[Offline Cache] Failed to clear cached items:", err);
  }
}
