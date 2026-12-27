import { create } from "zustand";
import { VaultItem, VaultrApiClient, deriveKey, resolveKdfParams, type KdfParams, decrypt, encrypt, encryptBinary, decryptBinary, NewVaultItemPayload, Template, DEFAULT_CARD_EASTER_EGGS } from "@vaultr/core";
import { cacheVaultItems, getCachedVaultItems, getCachedVaultSnapshot, clearCachedVaultItems, type OfflineKdfMeta } from "../services/sync";
import { unlockWithBiometrics, clearBiometricPassword, getStoredPasswordChangedAt, setStoredPasswordChangedAt, clearStoredPasswordChangedAt } from "../services/biometrics";
import { saveAccountSession, getSavedAccountSession, clearAccountSession, AccountUser } from "../services/auth";
import { syncAutofillCredentials, clearAutofillCredentials, lockAutofillSession, getPendingPasskeys, acknowledgePendingPasskeys, getPendingLogins, acknowledgePendingLogins } from "../services/autofill";
import { probeServerConnection, startConnectivityMonitor } from "../services/connectivity";
import { Platform, NativeModules } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';

import * as FileSystem from 'expo-file-system/legacy';
import { uint8ArrayToBase64, base64ToUint8Array } from "../utils/base64";
import { performNativeGoogleAuth } from "../services/googleAuth";

interface VaultState {
  // Auth state
  accountUser: AccountUser | null;
  accountToken: string | null;
  isAuthenticated: boolean;

  // Vault state
  items: VaultItem[];
  cryptoKey: CryptoKey | Uint8Array | null;
  masterPassword: string | null;
  activeUnlockKdf: KdfParams | null;
  isUnlocked: boolean;
  isLoading: boolean;
  isOnline: boolean;
  serverUrl: string;
  searchQuery: string;
  selectedFolder: string; // 'ALL', folder name
  selectedTemplate: string; // 'ALL', 'login', 'card', etc.
  customFolders: string[];
  cardEasterEggs: string[];
  lastPasswordChangedAt: string | null;
  twoFactorPending: { token: string; serverUrl: string; methods: string[] } | null;

  // Connectivity
  checkConnection: () => Promise<boolean>;
  fetchSiteConfig: () => Promise<void>;

  // Attachments
  fetchAttachments: (vaultItemId: string) => Promise<Array<{ id: string; name: string; sizeBytes: number; mimeType: string; createdAt: string }>>;
  uploadAttachment: (vaultItemId: string, doc: { uri: string; name: string; mimeType: string; size?: number }) => Promise<any>;
  downloadAndDecryptAttachment: (attachmentId: string, encryptedName: string) => Promise<{ name: string; bytes: Uint8Array }>;
  deleteAttachment: (attachmentId: string) => Promise<void>;

  // Actions
  setServerUrl: (url: string) => Promise<void>;
  setSearchQuery: (query: string) => void;
  setSelectedFolder: (folder: string) => void;
  setSelectedTemplate: (template: string) => void;

  // Folder Actions
  loadFolders?: () => Promise<void>;
  createFolder?: (name: string) => Promise<void>;
  addCustomFolder: (folderPath: string) => Promise<string>;
  renameFolder: (from: string, to: string) => Promise<void>;
  deleteFolder: (name: string, disposition?: "uncategorize" | "trash") => Promise<void>;

  // Auth actions
  initSession: () => Promise<void>;
  signInAccount: (email: string, password: string, url: string) => Promise<void>;
  registerAccount: (name: string, username: string, email: string, password: string, url: string) => Promise<void>;
  signInWithGoogle: (serverUrl?: string) => Promise<void>;
  verifyTwoFactor: (code: string, isBackupCode?: boolean) => Promise<void>;
  clearTwoFactorPending: () => void;
  updateAccountUser: (updates: Partial<AccountUser>) => Promise<void>;
  signOutAccount: () => Promise<void>;
  syncUserProfile: () => Promise<void>;

  // Key / Lock actions
  unlock: (masterPassword: string, customServerUrl?: string, isBiometricUnlock?: boolean) => Promise<void>;
  unlockWithBiometrics: () => Promise<boolean>;
  lock: () => void;
  fetchItems: () => Promise<void>;
  refreshItems: () => Promise<void>;
  decryptItemBlob: (blob: string) => Promise<string>;

  // CRUD actions
  createItem: (params: {
    name: string;
    unencryptedPayload: any;
    template?: Template;
    folder?: string | null;
    domain?: string | null;
    favorite?: boolean;
    hasTotp?: boolean;
    tags?: string[];
  }) => Promise<VaultItem>;
  updateItem: (
    id: string,
    params: {
      name?: string;
      unencryptedPayload?: any;
      template?: Template;
      folder?: string | null;
      domain?: string | null;
      favorite?: boolean;
      hasTotp?: boolean;
      tags?: string[];
    }
  ) => Promise<VaultItem>;
  trashItem: (id: string) => Promise<void>;
  restoreItem: (id: string) => Promise<void>;
  deleteItem: (id: string) => Promise<void>;
  toggleFavorite: (id: string) => Promise<void>;
  batchAction: (action: "trash" | "restore" | "purge" | "move", ids: string[], payload?: any) => Promise<void>;
  reencryptAllItems: (reEncrypted: Array<{ id: string; encryptedBlob: string }>) => Promise<void>;
  bulkImportItems: (
    itemsToImport: Array<{
      updateId?: string;
      name: string;
      folder?: string;
      template: Template;
      payload: any;
    }>,
    onProgress?: (percent: number) => void
  ) => Promise<{
    inserted: number;
    updated: number;
    insertedIds: string[];
    failedItems: Array<{ name: string; reason: string }>;
  }>;
}

/** Helper to instantiate an authenticated VaultrApiClient using current store state. */
function getApiClient(overrideServerUrl?: string): VaultrApiClient {
  const { serverUrl, accountToken } = useVaultStore.getState();
  const baseUrl = overrideServerUrl || serverUrl;
  return new VaultrApiClient({
    baseUrl,
    getToken: () => accountToken || "",
    getCookies: () => (accountToken ? `better-auth.session_token=${accountToken}` : ""),
    customFetch: (url: string | URL | Request, init: RequestInit = {}) => {
      const rawHeaders = init.headers;
      const headers: Record<string, string> = {};
      if (rawHeaders) {
        if (typeof (rawHeaders as any).forEach === "function") {
          (rawHeaders as any).forEach((value: string, key: string) => {
            headers[key] = value;
          });
        } else if (Array.isArray(rawHeaders)) {
          rawHeaders.forEach(([k, v]) => {
            headers[k] = v;
          });
        } else if (typeof rawHeaders === "object") {
          Object.assign(headers, rawHeaders);
        }
      }
      headers["User-Agent"] = `VaultrMobile/1.0 (${Platform.OS === "ios" ? "iOS" : "Android"})`;
      return fetch(url as any, { ...init, headers });
    },
  });
}

export function getDefaultServerUrl(): string {
  if (__DEV__) {
    try {
      const scriptURL = (NativeModules as any)?.SourceCode?.scriptURL;
      if (typeof scriptURL === "string") {
        const host = scriptURL.split("://")[1]?.split("/")[0]?.split(":")[0];
        if (host && host !== "localhost" && host !== "127.0.0.1") {
          return `http://${host}:3000`;
        }
      }
    } catch {}
  }
  return "https://vaultr.cvweb.qzz.io";
}

let twoFactorAttemptSeq = 0;
let activeTwoFactorAttemptId: number | null = null;

function getSnapshotKdfMeta(state: {
  activeUnlockKdf: KdfParams | null;
  accountUser: AccountUser | null;
}): OfflineKdfMeta {
  if (state.activeUnlockKdf) {
    return {
      kdfIterations: state.activeUnlockKdf.iterations,
      kdfSalt: state.activeUnlockKdf.salt,
    };
  }
  return {
    kdfIterations: state.accountUser?.kdfIterations ?? null,
    kdfSalt: state.accountUser?.kdfSalt ?? null,
  };
}

export const useVaultStore = create<VaultState>((set, get) => ({
  accountUser: null,
  accountToken: null,
  isAuthenticated: false,

  items: [],
  cryptoKey: null,
  masterPassword: null,
  activeUnlockKdf: null,
  isUnlocked: false,
  isLoading: false,
  isOnline: true,
  serverUrl: getDefaultServerUrl(),
  searchQuery: "",
  selectedFolder: "ALL",
  selectedTemplate: "ALL",
  customFolders: [],
  cardEasterEggs: DEFAULT_CARD_EASTER_EGGS,
  lastPasswordChangedAt: null,
  twoFactorPending: null,

  fetchSiteConfig: async () => {
    try {
      const { serverUrl } = get();
      if (!serverUrl) return;
      const cleanUrl = serverUrl.replace(/\/+$/, "");
      const res = await fetch(`${cleanUrl}/api/config/site`);
      if (!res.ok) return;
      const data = await res.json();
      if (data?.config?.cardEasterEggs && Array.isArray(data.config.cardEasterEggs) && data.config.cardEasterEggs.length > 0) {
        set({ cardEasterEggs: data.config.cardEasterEggs });
      }
    } catch {
      // Keep defaults on network error
    }
  },

  checkConnection: async () => {
    const { serverUrl } = get();
    const online = await probeServerConnection(serverUrl);
    set({ isOnline: online });
    if (online) {
      get().fetchSiteConfig().catch(() => {});
      if (get().isUnlocked) {
        await get().fetchItems().catch(() => {});
      }
    }
    return online;
  },

  initSession: async () => {
    const { token, user, serverUrl } = await getSavedAccountSession();
    if (serverUrl) set({ serverUrl });
    get().fetchSiteConfig().catch(() => {});
    if (token && user) {
      let customFolders: string[] = [];
      try {
        const cached = await AsyncStorage.getItem(`vaultr_custom_folders_${user.id}`);
        if (cached) customFolders = JSON.parse(cached);
      } catch {}
      set({ accountToken: token, accountUser: user, isAuthenticated: true, customFolders });
      get().syncUserProfile();
    }

    // Start background connectivity monitor
    startConnectivityMonitor(
      () => get().serverUrl,
      (online) => set({ isOnline: online }),
      () => {
        if (get().isUnlocked) {
          get().fetchItems().catch(() => {});
        }
      },
      () => get().isOnline
    );
  },

  syncUserProfile: async () => {
    const { accountToken, serverUrl, accountUser } = get();
    if (!accountToken || !serverUrl) return;
    try {
      const cleanUrl = serverUrl.replace(/\/+$/, "");
      const res = await fetch(`${cleanUrl}/api/me`, {
        headers: {
          "Authorization": `Bearer ${accountToken}`,
          "Cookie": `better-auth.session_token=${accountToken}`,
        },
      });
      
      if (!res.ok) {
        if (res.status === 401) {
          console.warn("[VaultStore] Session revoked on server during sync (401), logging out mobile device...");
          await get().signOutAccount();
        }
        return;
      }

      const data = await res.json();
      let resolvedKdfIterations = typeof data.kdfIterations === "number" ? data.kdfIterations : accountUser?.kdfIterations;
      let resolvedKdfSalt = data.kdfSalt !== undefined ? data.kdfSalt : accountUser?.kdfSalt;
      let resolvedProviders = accountUser?.providers;

      // Also fetch vault profile to sync lastPasswordChangedAt, KDF metadata, and linked providers
      try {
        const profRes = await fetch(`${cleanUrl}/api/vault/profile`, {
          headers: {
            "Authorization": `Bearer ${accountToken}`,
            "Cookie": `better-auth.session_token=${accountToken}`,
          },
        });
        if (profRes.ok) {
          const profData = await profRes.json();
          if (profData?.lastPasswordChangedAt !== undefined) {
            set({ lastPasswordChangedAt: profData.lastPasswordChangedAt });
          }
          if (typeof profData?.kdfIterations === "number") {
            resolvedKdfIterations = profData.kdfIterations;
          }
          if (profData?.kdfSalt !== undefined) {
            resolvedKdfSalt = profData.kdfSalt;
          }
          if (Array.isArray(profData?.providers)) {
            resolvedProviders = profData.providers;
          }
        }
      } catch (err) {
        console.warn("[VaultStore] Failed to fetch vault profile timestamp in syncUserProfile", err);
      }

      if (data.id) {
        const updatedUser: AccountUser = {
          id: data.id,
          email: data.email || accountUser?.email || "",
          name: data.displayName || data.name || accountUser?.name || "",
          image: data.avatarUrl || data.image || accountUser?.image,
          avatarUrl: data.avatarUrl || data.image || accountUser?.avatarUrl,
          kdfIterations: resolvedKdfIterations,
          kdfSalt: resolvedKdfSalt,
          providers: resolvedProviders,
        };
        await AsyncStorage.setItem(
          `vaultr_kdf_${data.id}`,
          JSON.stringify({ kdfIterations: resolvedKdfIterations ?? null, kdfSalt: resolvedKdfSalt ?? null })
        ).catch(() => {});
        await saveAccountSession(accountToken, updatedUser, cleanUrl);
        set({ accountUser: updatedUser });
      }
    } catch (err) {
      // Network errors (offline) should be ignored, don't log out.
      console.warn("[VaultStore] Failed to sync user profile", err);
    }
  },

  clearTwoFactorPending: () => {
    activeTwoFactorAttemptId = null;
    set({ twoFactorPending: null, isLoading: false });
  },

  signInAccount: async (email: string, password: string, url: string) => {
    activeTwoFactorAttemptId = null;
    set({ isLoading: true, twoFactorPending: null });
    try {
      const cleanUrl = url.replace(/\/+$/, "");
      const res = await fetch(`${cleanUrl}/api/auth/mobile-login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": `VaultrMobile/1.0 (${Platform.OS === "ios" ? "iOS" : "Android"})`,
          "Origin": cleanUrl,
          "Referer": `${cleanUrl}/`,
        },
        body: JSON.stringify({ email, password }),
      });

      if (!res.ok) {
        let errorMessage = "Invalid email or password.";
        try {
          const errData = await res.json();
          if (errData.message || errData.error) {
            errorMessage = errData.message || errData.error;
          }
        } catch {}
        throw new Error(errorMessage);
      }

      const data = await res.json();
      if (data?.twoFactorRequired && data?.twoFactorToken) {
        set({
          twoFactorPending: {
            token: data.twoFactorToken,
            serverUrl: cleanUrl,
            methods: Array.isArray(data.twoFactorMethods) ? data.twoFactorMethods : ["totp"],
          },
          isLoading: false,
        });
        return;
      }

      const resolvedUserId = data.user?.id || data.session?.userId;
      if (!resolvedUserId) {
        throw new Error("Authentication response missing user ID.");
      }

      const user: AccountUser = {
        id: resolvedUserId,
        email: data.user?.email || email,
        name: data.user?.name || email.split("@")[0],
        image: data.user?.image,
        avatarUrl: data.user?.avatarUrl || data.user?.image,
        kdfIterations: data.user?.kdfIterations,
        kdfSalt: data.user?.kdfSalt ?? null,
      };
      const token = data.token || data.session?.token || data.session?.id || "";

      await AsyncStorage.setItem(
        `vaultr_kdf_${user.id}`,
        JSON.stringify({ kdfIterations: user.kdfIterations ?? null, kdfSalt: user.kdfSalt ?? null })
      ).catch(() => {});
      await saveAccountSession(token, user, cleanUrl);
      set({
        accountToken: token,
        accountUser: user,
        isAuthenticated: true,
        serverUrl: cleanUrl,
        twoFactorPending: null,
        isLoading: false,
      });
    } catch (err: any) {
      set({ isLoading: false });
      throw err;
    }
  },

  registerAccount: async (name: string, username: string, email: string, password: string, url: string) => {
    activeTwoFactorAttemptId = null;
    set({ isLoading: true, twoFactorPending: null });
    try {
      const cleanUrl = url.replace(/\/+$/, "");
      const res = await fetch(`${cleanUrl}/api/auth/mobile-register`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": `VaultrMobile/1.0 (${Platform.OS === "ios" ? "iOS" : "Android"})`,
          "Origin": cleanUrl,
          "Referer": `${cleanUrl}/`,
        },
        body: JSON.stringify({ name, username, email, password }),
      });

      if (!res.ok) {
        let errorMessage = "Registration failed.";
        try {
          const errData = await res.json();
          if (errData.message || errData.error) {
            errorMessage = errData.message || errData.error;
          }
        } catch {}
        throw new Error(errorMessage);
      }

      const data = await res.json();
      const resolvedUserId = data.user?.id;
      if (!resolvedUserId) {
        throw new Error("Registration response missing user ID.");
      }

      const user: AccountUser = {
        id: resolvedUserId,
        email: data.user?.email || email,
        name: data.user?.name || username || name,
        image: data.user?.image,
        kdfIterations: data.user?.kdfIterations,
        kdfSalt: data.user?.kdfSalt ?? null,
      };
      const token = data.token || data.session?.token || data.session?.id || "";

      await saveAccountSession(token, user, cleanUrl);
      set({
        accountToken: token,
        accountUser: user,
        isAuthenticated: true,
        serverUrl: cleanUrl,
        isLoading: false,
      });
    } catch (err: any) {
      set({ isLoading: false });
      throw err;
    }
  },

  signInWithGoogle: async (url) => {
    activeTwoFactorAttemptId = null;
    set({ isLoading: true, twoFactorPending: null });
    try {
      const cleanUrl = (url || get().serverUrl).trim().replace(/\/+$/, "");
      const res = await performNativeGoogleAuth(cleanUrl);

      if (res.twoFactorRequired && res.twoFactorToken) {
        set({
          twoFactorPending: {
            token: res.twoFactorToken,
            serverUrl: cleanUrl,
            methods: res.twoFactorMethods || ["totp"],
          },
          isLoading: false,
        });
        return;
      }

      if (!res.success) {
        set({ isLoading: false });
        if (res.error && res.error !== "cancel") {
          throw new Error(res.error);
        }
        return;
      }

      if (!res.token || !res.user?.id) {
        throw new Error("Google authentication response missing user ID.");
      }

      const user: AccountUser = {
        id: res.user.id,
        email: res.user.email,
        name: res.user.name,
        image: res.user.image || res.user.avatarUrl || undefined,
        avatarUrl: res.user.avatarUrl || res.user.image || undefined,
        kdfIterations: res.user.kdfIterations,
        kdfSalt: res.user.kdfSalt ?? null,
      };
      await AsyncStorage.setItem(
        `vaultr_kdf_${user.id}`,
        JSON.stringify({ kdfIterations: user.kdfIterations ?? null, kdfSalt: user.kdfSalt ?? null })
      ).catch(() => {});
      await saveAccountSession(res.token, user, cleanUrl);
      set({
        accountToken: res.token,
        accountUser: user,
        isAuthenticated: true,
        serverUrl: cleanUrl,
        twoFactorPending: null,
        isLoading: false,
      });
    } catch (err: any) {
      set({ isLoading: false });
      throw err;
    }
  },

  verifyTwoFactor: async (code: string, isBackupCode = false) => {
    const pending = get().twoFactorPending;
    if (!pending) {
      throw new Error("No active two-factor challenge.");
    }
    const attemptId = ++twoFactorAttemptSeq;
    activeTwoFactorAttemptId = attemptId;
    const isStale = () => activeTwoFactorAttemptId !== attemptId;
    set({ isLoading: true });
    try {
      const cleanUrl = pending.serverUrl.replace(/\/+$/, "");
      const res = await fetch(`${cleanUrl}/api/auth/mobile-2fa`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": `VaultrMobile/1.0 (${Platform.OS === "ios" ? "iOS" : "Android"})`,
          "Origin": cleanUrl,
          "Referer": `${cleanUrl}/`,
        },
        body: JSON.stringify({
          code: code.trim(),
          twoFactorToken: pending.token,
          isBackupCode,
          trustDevice: true,
        }),
      });
      if (isStale()) return;

      const data = await res.json().catch(() => ({}));
      if (isStale()) return;
      if (!res.ok) {
        throw new Error(data?.error || data?.message || "Invalid verification code.");
      }

      if (!data?.user?.id || !data?.token) {
        throw new Error("Two-factor response missing verified user session.");
      }

      const user: AccountUser = {
        id: data.user.id,
        email: data.user.email || "",
        name: data.user.name || "",
        image: data.user.image || data.user.avatarUrl || undefined,
        avatarUrl: data.user.avatarUrl || data.user.image || undefined,
        kdfIterations: data.user.kdfIterations,
        kdfSalt: data.user.kdfSalt ?? null,
      };
      if (isStale()) return;

      await AsyncStorage.setItem(
        `vaultr_kdf_${user.id}`,
        JSON.stringify({ kdfIterations: user.kdfIterations ?? null, kdfSalt: user.kdfSalt ?? null })
      ).catch(() => {});
      if (isStale()) return;

      await saveAccountSession(data.token, user, cleanUrl);
      if (isStale()) {
        // Attempt was cancelled or superseded during persistence; roll back only if we still own it
        const { clearAccountSessionIfToken } = await import("../services/auth");
        await clearAccountSessionIfToken(data.token);
        return;
      }

      activeTwoFactorAttemptId = null;
      set({
        accountToken: data.token,
        accountUser: user,
        isAuthenticated: true,
        serverUrl: cleanUrl,
        twoFactorPending: null,
        isLoading: false,
      });
    } catch (err: any) {
      if (isStale()) {
        return;
      }
      activeTwoFactorAttemptId = null;
      set({ isLoading: false });
      throw err;
    }
  },

  updateAccountUser: async (updates: Partial<AccountUser>) => {
    const { accountUser, accountToken, serverUrl } = get();
    if (!accountUser) return;
    const img = updates.image ?? updates.avatarUrl ?? accountUser.image ?? accountUser.avatarUrl;
    const newUser: AccountUser = {
      ...accountUser,
      ...updates,
      image: img,
      avatarUrl: img,
    };
    if (accountToken && serverUrl) {
      await saveAccountSession(accountToken, newUser, serverUrl);
    }
    set({ accountUser: newUser });
  },

  signOutAccount: async () => {
    syncSessionGen += 1;
    const { serverUrl, accountToken, accountUser } = get();
    if (serverUrl && accountToken) {
      const cleanUrl = serverUrl.replace(/\/+$/, "");
      try {
        await fetch(`${cleanUrl}/api/auth/sign-out`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${accountToken}`,
            "Cookie": `better-auth.session_token=${accountToken}`,
            "User-Agent": `VaultrMobile/1.0 (${Platform.OS === "ios" ? "iOS" : "Android"})`,
          },
        });
      } catch (err) {
        console.warn("[VaultStore] Failed to sign out on server", err);
      }
    }

    if (accountUser?.id) {
      await clearCachedVaultItems(accountUser.id);
    }
    activeTwoFactorAttemptId = null;
    await clearAutofillCredentials();
    await clearBiometricPassword();
    await clearStoredPasswordChangedAt();
    await clearAccountSession();
    get().lock();
    set({
      accountToken: null,
      accountUser: null,
      isAuthenticated: false,
      lastPasswordChangedAt: null,
      twoFactorPending: null,
    });
  },

  setServerUrl: async (serverUrl: string) => {
    set({ serverUrl });
    get().fetchSiteConfig().catch(() => {});
  },
  setSearchQuery: (searchQuery: string) => { set({ searchQuery }); },
  setSelectedFolder: (selectedFolder: string) => { set({ selectedFolder }); },
  setSelectedTemplate: (selectedTemplate: string) => { set({ selectedTemplate }); },

  unlock: async (masterPassword: string, customServerUrl?: string, isBiometricUnlock?: boolean) => {
    set({ isLoading: true });
    try {
      const serverUrl = customServerUrl || get().serverUrl;
      const { accountUser, accountToken } = get();
      if (!accountUser?.id) {
        throw new Error("Account session missing user ID. Please sign in again.");
      }
      const api = getApiClient(serverUrl);

      let kdfProfile: { kdfIterations?: number | null; kdfSalt?: string | null } = {
        kdfIterations: accountUser.kdfIterations ?? null,
        kdfSalt: accountUser.kdfSalt ?? null,
      };
      try {
        const cachedKdfRaw = await AsyncStorage.getItem(`vaultr_kdf_${accountUser.id}`);
        if (cachedKdfRaw) {
          const parsedKdf = JSON.parse(cachedKdfRaw);
          if (parsedKdf) kdfProfile = parsedKdf;
        }
      } catch {}

      // Fetch live profile KDF params (and verify biometric freshness when applicable)
      if (accountToken && serverUrl) {
        try {
          const cleanUrl = serverUrl.replace(/\/+$/, "");
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 3500);
          const profRes = await fetch(`${cleanUrl}/api/vault/profile`, {
            headers: {
              "Authorization": `Bearer ${accountToken}`,
              "Cookie": `better-auth.session_token=${accountToken}`,
            },
            signal: controller.signal,
          });
          clearTimeout(timer);
          if (profRes.ok) {
            const profData = await profRes.json();
            if (typeof profData?.kdfIterations === "number" || profData?.kdfSalt !== undefined) {
              kdfProfile = {
                kdfIterations: profData?.kdfIterations ?? null,
                kdfSalt: profData?.kdfSalt ?? null,
              };
              AsyncStorage.setItem(`vaultr_kdf_${accountUser.id}`, JSON.stringify(kdfProfile)).catch(() => {});
            }

            if (isBiometricUnlock) {
              const serverChangedAt = profData?.lastPasswordChangedAt || null;
              const storedChangedAt = await getStoredPasswordChangedAt();

              let isStale = false;
              if (serverChangedAt) {
                if (!storedChangedAt) {
                  isStale = true;
                } else {
                  const serverTime = new Date(serverChangedAt).getTime();
                  const storedTime = new Date(storedChangedAt).getTime();
                  if (serverTime > storedTime) {
                    isStale = true;
                  }
                }
              }

              if (isStale) {
                console.warn("[VaultStore] Stale biometric detected! Password changed on server at:", serverChangedAt, "Stored at:", storedChangedAt);
                await clearBiometricPassword();
                await clearCachedVaultItems(accountUser.id);
                await clearAutofillCredentials();
                throw new Error("STALE_BIOMETRIC");
              }
            }
          }
        } catch (staleErr: any) {
          if (staleErr?.message === "STALE_BIOMETRIC") {
            throw staleErr;
          }
          // Network timeout or offline: proceed with cached kdfProfile
        }
      }

      const effectiveKdf = resolveKdfParams(accountUser.id, kdfProfile);
      let isOnline = true;
      let offlineKdf: OfflineKdfMeta | null = null;

      // ⚡ Parallel: derive crypto key AND fetch items & custom folders concurrently
      const [initialKey, items, serverFolders] = await Promise.all([
        deriveKey(masterPassword, effectiveKdf.salt, effectiveKdf.iterations),
        api.getItems().catch(async (err: any) => {
          if (
            err?.status === 401 ||
            (err?.message &&
              (err.message.includes("401") || err.message.toLowerCase().includes("unauthorized")))
          ) {
            console.warn("[VaultStore] Session revoked on server (401) during unlock, logging out mobile device...");
            await get().signOutAccount();
            throw new Error("Session revoked. Please sign in again.");
          }
          console.warn("[VaultStore] Remote fetch failed during unlock, loading offline cache:", err);
          isOnline = false;
          const snap = await getCachedVaultSnapshot(accountUser?.id);
          if (!snap.items || snap.items.length === 0) {
            throw new Error("No internet connection and no offline cached data found. Connect to internet to load your vault.");
          }
          offlineKdf = snap.kdf ?? null;
          return snap.items;
        }),
        api.getFolders().catch(() => []),
      ]);

      // Use the KDF parameters paired with the offline snapshot when falling back to cache
      let key = initialKey;
      let activeKdf = effectiveKdf;
      if (!isOnline && offlineKdf) {
        const snapKdf = resolveKdfParams(accountUser.id, offlineKdf);
        if (snapKdf.iterations !== effectiveKdf.iterations || snapKdf.salt !== effectiveKdf.salt) {
          activeKdf = snapKdf;
          key = await deriveKey(masterPassword, snapKdf.salt, snapKdf.iterations);
        }
      }

      // Load cached custom folders and merge with server folders
      let customFolders: string[] = [];
      if (accountUser?.id) {
        try {
          const cachedFolders = await AsyncStorage.getItem(`vaultr_custom_folders_${accountUser.id}`);
          if (cachedFolders) {
            customFolders = JSON.parse(cachedFolders);
          }
        } catch {}
      }
      const cleanServerFolders = (serverFolders || []).map((f: any) => typeof f === "string" ? f : f?.name || f?.path || "").filter(Boolean);
      customFolders = Array.from(new Set([...customFolders, ...cleanServerFolders])).sort();
      if (accountUser?.id && customFolders.length > 0) {
        AsyncStorage.setItem(`vaultr_custom_folders_${accountUser.id}`, JSON.stringify(customFolders)).catch(() => {});
      }

      // Zero-Knowledge Master Password Validation: test decrypting a sample item
      const testItem = items.find((i) => !!i.encryptedBlob);
      if (testItem) {
        try {
          await decrypt(key, testItem.encryptedBlob);
        } catch (err) {
          if (isBiometricUnlock) {
            console.warn("[VaultStore] Biometric password failed to decrypt vault item. Clearing stale biometric.");
            await clearBiometricPassword();
            if (accountUser?.id) {
              await clearCachedVaultItems(accountUser.id);
            }
            await clearAutofillCredentials();
            throw new Error("STALE_BIOMETRIC");
          }
          throw new Error("Incorrect master password.");
        }
      }

      if (isOnline) {
        await cacheVaultItems(items, accountUser?.id, {
          kdfIterations: activeKdf.iterations,
          kdfSalt: activeKdf.salt,
        });
      }

      set({
        cryptoKey: key,
        masterPassword,
        activeUnlockKdf: activeKdf,
        items,
        customFolders,
        isUnlocked: true,
        isLoading: false,
        isOnline,
        serverUrl,
      });

      // ⚡ Non-blocking: sync profile and autofill store
      if (isOnline) {
        get().syncUserProfile().catch(() => {});
      }
      setTimeout(() => {
        syncAutofillStore();
      }, 0);
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },

  unlockWithBiometrics: async () => {
    const res = await unlockWithBiometrics();
    if (!res.success || !res.password) return false;
    await get().unlock(res.password, undefined, true);
    return true;
  },

  lock: () => {
    syncSessionGen += 1;
    // 🛡️ Invalidate native unlocked state while keeping encrypted cached credentials
    // so Android Autofill / Credential Manager require fresh biometric unlock.
    lockAutofillSession().catch(() => {});
    set({
      items: [],
      cryptoKey: null,
      masterPassword: null,
      activeUnlockKdf: null,
      isUnlocked: false,
    });
  },

  fetchItems: async () => {
    const api = getApiClient();
    const { accountUser } = get();
    const syncPromise = get().syncUserProfile().catch(() => {});
    try {
      const [items, serverFolders] = await Promise.all([
        api.getItems(),
        api.getFolders().catch(() => []),
        syncPromise,
      ]);

      const latestState = get();
      const unlockKdf = latestState.activeUnlockKdf;
      const latestUser = latestState.accountUser;
      const currentCryptoKey = latestState.cryptoKey;

      // Validate that server KDF generation & fetched ciphertext still match the active unlock key before caching
      if (latestState.isUnlocked && unlockKdf && latestUser?.id) {
        const latestServerKdf = resolveKdfParams(latestUser.id, latestUser);
        if (
          latestServerKdf.iterations !== unlockKdf.iterations ||
          latestServerKdf.salt !== unlockKdf.salt
        ) {
          console.warn("[VaultStore] Server KDF generation changed since unlock; locking stale session without overwriting snapshot.");
          get().lock();
          return;
        }
        const sampleItem = items.find((i) => !!i.encryptedBlob);
        if (sampleItem && currentCryptoKey) {
          try {
            await decrypt(currentCryptoKey, sampleItem.encryptedBlob);
          } catch {
            console.warn("[VaultStore] Fetched ciphertext does not match active unlock key; locking stale session without overwriting snapshot.");
            get().lock();
            return;
          }
        }
        await cacheVaultItems(items, latestUser.id, {
          kdfIterations: unlockKdf.iterations,
          kdfSalt: unlockKdf.salt,
        });
      }

      const cleanServerFolders = (serverFolders || []).map((f: any) => typeof f === "string" ? f : f?.name || f?.path || "").filter(Boolean);
      const cleanCurrentCustom = (get().customFolders || []).map((f: any) => typeof f === "string" ? f : f?.name || f?.path || "").filter(Boolean);
      const mergedCustom = Array.from(new Set([...cleanCurrentCustom, ...cleanServerFolders])).sort();

      set({ items, customFolders: mergedCustom, isOnline: true });
      setTimeout(() => {
        syncAutofillStore();
      }, 0);

      if (accountUser?.id && mergedCustom.length > 0) {
        await AsyncStorage.setItem(`vaultr_custom_folders_${accountUser.id}`, JSON.stringify(mergedCustom));
      }
    } catch (err: any) {
      if (err?.status === 401 || (err?.message && (err.message.includes("401") || err.message.toLowerCase().includes("unauthorized")))) {
        console.warn("[VaultStore] Session revoked on server (401), logging out mobile device...");
        await get().signOutAccount();
        return;
      }
      console.warn("[VaultStore] Failed to fetch online items, loading cache:", err);
      const cached = await getCachedVaultItems(accountUser?.id);
      let cachedFolders: string[] = [];
      if (accountUser?.id) {
        try {
          const raw = await AsyncStorage.getItem(`vaultr_custom_folders_${accountUser.id}`);
          if (raw) cachedFolders = JSON.parse(raw);
        } catch {}
      }
      set({ items: cached, customFolders: cachedFolders, isOnline: false });
    }
  },

  refreshItems: async () => {
    return get().fetchItems();
  },

  decryptItemBlob: async (blob: string) => {
    const { cryptoKey } = get();
    if (!cryptoKey) throw new Error("Vault is locked");
    return decrypt(cryptoKey, blob);
  },

  createItem: async (params) => {
    const { cryptoKey, isOnline, accountUser, isUnlocked } = get();
    if (!cryptoKey || !isUnlocked) throw new Error("Vault is locked");
    if (!isOnline) {
      throw new Error("Internet connection is required to create items.");
    }

    const opGen = syncSessionGen;
    const opUserId = accountUser?.id ?? null;
    const opApi = getApiClient();

    const encryptedBlob = await encrypt(cryptoKey, JSON.stringify(params.unencryptedPayload));
    const payload: NewVaultItemPayload = {
      name: params.name,
      encryptedBlob,
      domain: params.domain ?? undefined,
      folder: params.folder ? params.folder.trim() : null,
      template: params.template || "login",
      favorite: params.favorite || false,
      hasTotp: params.hasTotp || false,
      tags: params.tags || [],
    };

    if (opGen !== syncSessionGen || !get().isUnlocked || (get().accountUser?.id ?? null) !== opUserId) {
      throw new Error("Vault session changed before creating item.");
    }

    const createdItem = await opApi.createItem(payload);
    if (opGen !== syncSessionGen || !get().isUnlocked || (get().accountUser?.id ?? null) !== opUserId) {
      return createdItem;
    }

    const updatedItems = [createdItem, ...get().items.filter((i) => i.id !== createdItem.id)];
    set({ items: updatedItems });
    await cacheVaultItems(updatedItems, opUserId ?? undefined, getSnapshotKdfMeta(get()));
    setTimeout(() => {
      if (opGen === syncSessionGen && get().isUnlocked && (get().accountUser?.id ?? null) === opUserId) {
        syncAutofillStore();
      }
    }, 0);
    return createdItem;
  },

  updateItem: async (id, params) => {
    const { cryptoKey, items, isOnline, accountUser } = get();
    if (!cryptoKey) throw new Error("Vault is locked");
    if (!isOnline) {
      throw new Error("Internet connection is required to update items.");
    }

    const existing = items.find((i) => i.id === id);
    if (!existing) throw new Error("Item not found");

    const patch: Partial<VaultItem> = {};
    if (params.name !== undefined) patch.name = params.name;
    if (params.domain !== undefined) patch.domain = params.domain ? params.domain.trim() : null;
    if (params.folder !== undefined) patch.folder = params.folder ? params.folder.trim() : null;
    if (params.template !== undefined) patch.template = params.template;
    if (params.favorite !== undefined) patch.favorite = params.favorite;
    if (params.hasTotp !== undefined) patch.hasTotp = params.hasTotp;
    if (params.tags !== undefined) patch.tags = params.tags;

    if (params.unencryptedPayload !== undefined) {
      patch.encryptedBlob = await encrypt(cryptoKey, JSON.stringify(params.unencryptedPayload));
    }

    const api = getApiClient();
    const serverUpdated = await api.updateItem(id, patch);
    const finalItems = get().items.map((i) => (i.id === id ? serverUpdated : i));
    set({ items: finalItems });
    await cacheVaultItems(finalItems, accountUser?.id, getSnapshotKdfMeta(get()));
    setTimeout(() => {
      syncAutofillStore();
    }, 0);
    return serverUpdated;
  },

  trashItem: async (id) => {
    const { isOnline, accountUser } = get();
    if (!isOnline) {
      throw new Error("Internet connection is required to move items to trash.");
    }
    const deletedAt = new Date().toISOString();
    const api = getApiClient();
    await api.updateItem(id, { deletedAt });
    const updatedItems = get().items.map((i) => (i.id === id ? { ...i, deletedAt } : i));
    set({ items: updatedItems });
    await cacheVaultItems(updatedItems, accountUser?.id, getSnapshotKdfMeta(get()));
    setTimeout(() => {
      syncAutofillStore();
    }, 0);
  },

  restoreItem: async (id) => {
    const { isOnline, accountUser } = get();
    if (!isOnline) {
      throw new Error("Internet connection is required to restore items.");
    }
    const api = getApiClient();
    await api.updateItem(id, { deletedAt: null });
    const updatedItems = get().items.map((i) => (i.id === id ? { ...i, deletedAt: null } : i));
    set({ items: updatedItems });
    await cacheVaultItems(updatedItems, accountUser?.id, getSnapshotKdfMeta(get()));
    setTimeout(() => {
      syncAutofillStore();
    }, 0);
  },

  deleteItem: async (id) => {
    const { isOnline, accountUser } = get();
    if (!isOnline) {
      throw new Error("Internet connection is required to permanently delete items.");
    }
    const api = getApiClient();
    await api.hardDeleteItem(id);
    const updatedItems = get().items.filter((i) => i.id !== id);
    set({ items: updatedItems });
    await cacheVaultItems(updatedItems, accountUser?.id, getSnapshotKdfMeta(get()));
    setTimeout(() => {
      syncAutofillStore();
    }, 0);
  },

  toggleFavorite: async (id) => {
    const { items, isOnline, accountUser } = get();
    if (!isOnline) {
      throw new Error("Internet connection is required to update favorites.");
    }
    const target = items.find((i) => i.id === id);
    if (!target) return;
    const newFav = !target.favorite;
    const api = getApiClient();
    await api.updateItem(id, { favorite: newFav });
    const updatedItems = get().items.map((i) => (i.id === id ? { ...i, favorite: newFav } : i));
    set({ items: updatedItems });
    await cacheVaultItems(updatedItems, accountUser?.id, getSnapshotKdfMeta(get()));
  },

  addCustomFolder: async (folderPath: string) => {
    const trimmed = folderPath.trim();
    if (!trimmed) return "";
    const { customFolders, accountUser, isOnline } = get();
    if (!isOnline) {
      throw new Error("Internet connection is required to create folders.");
    }
    const api = getApiClient();
    const res = await api.createFolder(trimmed);

    const canonical =
      typeof res?.folder === "string" && res.folder.trim()
        ? res.folder.trim()
        : trimmed.split("/").map((s) => s.trim()).filter(Boolean).join("/");

    let next: string[];
    if (Array.isArray(res?.customFolders)) {
      next = Array.from(
        new Set<string>(res.customFolders.filter((f): f is string => typeof f === "string" && Boolean(f)))
      ).sort();
    } else {
      const parts = canonical.split("/").filter(Boolean);
      const toAdd: string[] = [];
      let curr = "";
      for (const p of parts) {
        curr = curr ? `${curr}/${p}` : p;
        toAdd.push(curr);
      }
      next = Array.from(new Set<string>([...customFolders, ...toAdd])).sort();
    }

    set({ customFolders: next });
    if (accountUser?.id) {
      try {
        await AsyncStorage.setItem(`vaultr_custom_folders_${accountUser.id}`, JSON.stringify(next));
      } catch {}
    }
    return canonical;
  },

  renameFolder: async (from: string, to: string) => {
    const { items, customFolders, accountUser, isOnline } = get();
    if (!isOnline) {
      throw new Error("Internet connection is required to rename folders.");
    }
    const normTo = to.split("/").map((s) => s.trim()).filter(Boolean).join("/");
    if (!from || !normTo || from === normTo) return;

    const api = getApiClient();
    const res = await api.renameFolder(from, normTo);

    const fromPrefix = `${from}/`;
    const fromLen = from.length;

    const updatedItems = items.map((item) => {
      if (!item.folder) return item;
      if (item.folder === from) {
        return { ...item, folder: normTo, updatedAt: new Date().toISOString() };
      }
      if (item.folder.startsWith(fromPrefix)) {
        const sub = item.folder.slice(fromLen);
        return { ...item, folder: `${normTo}${sub}`, updatedAt: new Date().toISOString() };
      }
      return item;
    });

    const nextCustom = Array.isArray(res?.customFolders)
      ? Array.from(
          new Set<string>(res.customFolders.filter((f): f is string => typeof f === "string" && Boolean(f)))
        ).sort()
      : Array.from(
          new Set<string>(
            customFolders.map((f) => {
              if (f === from) return normTo;
              if (f.startsWith(fromPrefix)) return `${normTo}${f.slice(fromLen)}`;
              return f;
            })
          )
        ).sort();

    set({ items: updatedItems, customFolders: nextCustom });
    await cacheVaultItems(updatedItems, accountUser?.id, getSnapshotKdfMeta(get()));
    if (accountUser?.id) {
      try {
        await AsyncStorage.setItem(`vaultr_custom_folders_${accountUser.id}`, JSON.stringify(nextCustom));
      } catch {}
    }
  },

  deleteFolder: async (folderName: string, disposition = "uncategorize") => {
    const { items, customFolders, accountUser, isOnline } = get();
    if (!isOnline) {
      throw new Error("Internet connection is required to delete folders.");
    }
    const api = getApiClient();
    await api.deleteFolder(folderName, disposition);

    const namePrefix = `${folderName}/`;
    const now = new Date().toISOString();

    const updatedItems = items.map((item) => {
      if (!item.folder) return item;
      const isTarget = item.folder === folderName || item.folder.startsWith(namePrefix);
      if (!isTarget) return item;

      if (disposition === "trash") {
        return { ...item, deletedAt: now, updatedAt: now };
      } else {
        return { ...item, folder: undefined, updatedAt: now };
      }
    });

    const nextCustom = customFolders.filter(
      (f) => f !== folderName && !f.startsWith(namePrefix)
    );

    set({ items: updatedItems, customFolders: nextCustom });
    await cacheVaultItems(updatedItems, accountUser?.id, getSnapshotKdfMeta(get()));
    if (accountUser?.id) {
      try {
        await AsyncStorage.setItem(`vaultr_custom_folders_${accountUser.id}`, JSON.stringify(nextCustom));
      } catch {}
    }
  },

  batchAction: async (action, ids, payload) => {
    if (!ids || ids.length === 0) return;
    const { items, isOnline, accountUser } = get();
    if (!isOnline) {
      throw new Error("Internet connection is required for batch actions.");
    }

    const api = getApiClient();
    await api.batchAction(action, ids, payload);

    const idSet = new Set(ids);
    let updatedItems = [...items];
    const now = new Date().toISOString();

    if (action === "trash") {
      updatedItems = items.map((i) => (idSet.has(i.id) ? { ...i, deletedAt: now } : i));
    } else if (action === "restore") {
      updatedItems = items.map((i) => (idSet.has(i.id) ? { ...i, deletedAt: null } : i));
    } else if (action === "purge") {
      updatedItems = items.filter((i) => !idSet.has(i.id));
    } else if (action === "move" && payload?.folder !== undefined) {
      updatedItems = items.map((i) => (idSet.has(i.id) ? { ...i, folder: payload.folder, updatedAt: now } : i));
    }

    set({ items: updatedItems });
    await cacheVaultItems(updatedItems, accountUser?.id, getSnapshotKdfMeta(get()));
  },

  reencryptAllItems: async (reEncrypted) => {
    if (!reEncrypted || reEncrypted.length === 0) return;
    const { isOnline, accountUser } = get();
    if (!isOnline) {
      throw new Error("Internet connection is required to re-encrypt items.");
    }
    const blobMap = new Map(reEncrypted.map((r) => [r.id, r.encryptedBlob]));
    const now = new Date().toISOString();

    const api = getApiClient();
    await api.reencryptItems(reEncrypted);

    const updatedItems = get().items.map((i) =>
      blobMap.has(i.id) ? { ...i, encryptedBlob: blobMap.get(i.id)!, updatedAt: now } : i
    );
    set({ items: updatedItems });
    await cacheVaultItems(updatedItems, accountUser?.id, getSnapshotKdfMeta(get()));
  },

  fetchAttachments: async (vaultItemId: string) => {
    const { cryptoKey } = get();
    if (!cryptoKey) return [];
    const api = getApiClient();
    const list = await api.getAttachments(vaultItemId);
    const decryptedList = [];
    for (const item of list) {
      try {
        const name = await decrypt(cryptoKey, item.encryptedName);
        decryptedList.push({
          id: item.id,
          name,
          sizeBytes: item.sizeBytes,
          mimeType: item.mimeType,
          createdAt: item.createdAt,
        });
      } catch {
        decryptedList.push({
          id: item.id,
          name: "Encrypted File",
          sizeBytes: item.sizeBytes,
          mimeType: item.mimeType,
          createdAt: item.createdAt,
        });
      }
    }
    return decryptedList;
  },

  uploadAttachment: async (vaultItemId: string, doc: { uri: string; name: string; mimeType: string; size?: number }) => {
    const { cryptoKey, isOnline, serverUrl, accountToken } = get();
    if (!cryptoKey) throw new Error("Vault is locked");
    if (!isOnline) {
      throw new Error("Internet connection is required to upload attachments.");
    }

    // Android content:// URIs (from media picker) cannot be read directly by FileSystem or fetch.
    // The ONLY reliable approach is to copy via the native ContentResolver into our private cache.
    let readableUri = doc.uri;
    let didCopy = false;
    if (doc.uri.startsWith("content://")) {
      const destUri = FileSystem.cacheDirectory + "pick_" + Date.now() + ".tmp";
      await FileSystem.copyAsync({ from: doc.uri, to: destUri });
      readableUri = destUri;
      didCopy = true;
    }

    let base64Content: string;
    try {
      base64Content = await FileSystem.readAsStringAsync(readableUri, {
        encoding: FileSystem.EncodingType.Base64,
      });
    } finally {
      if (didCopy) {
        FileSystem.deleteAsync(readableUri, { idempotent: true }).catch(() => {});
      }
    }

    const rawBytes = base64ToUint8Array(base64Content);

    // Encrypt file contents and filename with AES-256-GCM
    const encryptedBytes = await encryptBinary(cryptoKey, rawBytes);
    const encryptedName = await encrypt(cryptoKey, doc.name);

    // Write encrypted bytes to a temp file to upload
    const tempUri = FileSystem.cacheDirectory + 'enc_' + Date.now() + '.bin';
    const encryptedBase64 = uint8ArrayToBase64(encryptedBytes);
    await FileSystem.writeAsStringAsync(tempUri, encryptedBase64, { encoding: FileSystem.EncodingType.Base64 });

    const cleanBaseUrl = serverUrl.replace(/\/+$/, "");

    // Build auth headers — Better Auth needs both the Bearer token AND the session cookie
    const authHeaders: Record<string, string> = {
      "User-Agent": `VaultrMobile/1.0 (${Platform.OS === "ios" ? "ios" : "android"})`,
      "Origin": cleanBaseUrl,
      "Referer": `${cleanBaseUrl}/`,
    };
    if (accountToken) {
      authHeaders["Authorization"] = `Bearer ${accountToken}`;
      authHeaders["Cookie"] = `better-auth.session_token=${accountToken}`;
    }

    const uploadUrl = `${cleanBaseUrl}/api/vault/attachments`;

    try {
      // Use FileSystem.uploadAsync — the ONLY reliable multipart upload path on Hermes/Android.
      // Standard fetch + FormData + file URI is broken in React Native's JS engine for binary data.
      const uploadResult = await FileSystem.uploadAsync(uploadUrl, tempUri, {
        httpMethod: "POST",
        uploadType: FileSystem.FileSystemUploadType.MULTIPART,
        fieldName: "encryptedFile",
        mimeType: "application/octet-stream",
        parameters: {
          vaultItemId,
          encryptedName,
          mimeType: doc.mimeType || "application/octet-stream",
        },
        headers: authHeaders,
      });

      await FileSystem.deleteAsync(tempUri, { idempotent: true }).catch(() => {});

      if (uploadResult.status < 200 || uploadResult.status >= 300) {
        let errMsg = `Upload failed with status ${uploadResult.status}`;
        try {
          const parsed = JSON.parse(uploadResult.body);
          if (parsed.error) errMsg = parsed.error;
        } catch {}
        throw new Error(errMsg);
      }

      return JSON.parse(uploadResult.body);
    } catch (err) {
      await FileSystem.deleteAsync(tempUri, { idempotent: true }).catch(() => {});
      throw err;
    }
  },

  downloadAndDecryptAttachment: async (attachmentId: string, encryptedName: string) => {
    const { cryptoKey, serverUrl, accountToken } = get();
    if (!cryptoKey) throw new Error("Vault is locked");

    const cleanBaseUrl = serverUrl.replace(/\/+$/, "");

    // Download using expo-file-system to avoid RN fetch() binary ArrayBuffer corruption.
    // IMPORTANT: Better Auth validates sessions via the `better-auth.session_token` cookie.
    // The Authorization header alone is not sufficient — we must send both.
    const downloadUri = FileSystem.cacheDirectory + 'download_' + Date.now() + '.bin';
    const headers: Record<string, string> = {
      "User-Agent": `VaultrMobile/1.0 (${Platform.OS === "ios" ? "iOS" : "Android"})`,
      "Origin": cleanBaseUrl,
      "Referer": `${cleanBaseUrl}/`,
    };
    if (accountToken) {
      headers["Authorization"] = `Bearer ${accountToken}`;
      headers["Cookie"] = `better-auth.session_token=${accountToken}`;
    }

    const downloadUrl = `${cleanBaseUrl}/api/vault/attachments/${encodeURIComponent(attachmentId)}/download`;
    const { status } = await FileSystem.downloadAsync(downloadUrl, downloadUri, { headers });

    if (status !== 200) {
      await FileSystem.deleteAsync(downloadUri, { idempotent: true }).catch(() => {});
      throw new Error(`Download failed with status ${status}`);
    }

    const encryptedBase64 = await FileSystem.readAsStringAsync(downloadUri, { encoding: FileSystem.EncodingType.Base64 });
    const encryptedBytes = base64ToUint8Array(encryptedBase64);
    await FileSystem.deleteAsync(downloadUri, { idempotent: true }).catch(() => {});

    const decryptedBytes = await decryptBinary(cryptoKey, encryptedBytes);

    // encryptedName may already be decrypted (when called from fetchAttachments path),
    // or may be the raw encrypted blob (when called directly with the DB value).
    // Try to decrypt; if that fails (not a valid ciphertext), use as-is.
    let name = "attachment.bin";
    try {
      name = await decrypt(cryptoKey, encryptedName);
    } catch {
      // encryptedName was already plaintext (pre-decrypted by fetchAttachments)
      if (encryptedName && encryptedName.trim().length > 0) name = encryptedName;
    }

    return { name, bytes: decryptedBytes };
  },

  deleteAttachment: async (attachmentId: string) => {
    const { isOnline } = get();
    if (!isOnline) {
      throw new Error("Internet connection is required to delete attachments.");
    }
    const api = getApiClient();
    await api.deleteAttachment(attachmentId);
  },

  bulkImportItems: async (itemsToImport, onProgress) => {
    const { cryptoKey, isOnline } = get();
    if (!cryptoKey) throw new Error("Vault is locked");
    if (!isOnline) {
      throw new Error("Internet connection is required to import items.");
    }

    const CHUNK_SIZE = 50;
    let totalInserted = 0;
    let totalUpdated = 0;
    const allInsertedIds: string[] = [];
    const allFailedItems: Array<{ name: string; reason: string }> = [];
    const api = getApiClient();

    for (let i = 0; i < itemsToImport.length; i += CHUNK_SIZE) {
      const chunk = itemsToImport.slice(i, i + CHUNK_SIZE);
      const validEncryptedItems: any[] = [];

      for (const item of chunk) {
        try {
          const encryptedBlob = await encrypt(cryptoKey, JSON.stringify(item.payload));
          const primaryUrl = item.payload.url || (item.payload.urls && item.payload.urls[0]) || "";
          let domain: string | null = null;
          if (primaryUrl) {
            const trimmed = primaryUrl.trim().toLowerCase();
            if (trimmed.startsWith("androidapp:")) {
              domain = trimmed;
            } else {
              const withoutScheme = trimmed.replace(/^[a-zA-Z]+:\/\//, "");
              const host = withoutScheme.split("/")[0]?.split("?")[0]?.split("#")[0]?.split(":")[0];
              domain = host && host.length > 0 ? host : null;
            }
          }

          validEncryptedItems.push({
            id: item.updateId || undefined,
            name: item.name,
            folder: item.folder ? item.folder.trim() : null,
            encryptedBlob,
            domain,
            template: item.template || item.payload._template || "login",
            tags: [],
            favorite: false,
            hasTotp: !!item.payload.totpSecret,
          });
        } catch (encErr: any) {
          allFailedItems.push({
            name: item.name,
            reason: encErr?.message || "Failed to encrypt entry",
          });
        }
      }

      if (validEncryptedItems.length > 0) {
        try {
          const res = await api.importItems(validEncryptedItems);
          totalInserted += res.inserted || 0;
          totalUpdated += res.updated || 0;
          if (res.insertedIds && Array.isArray(res.insertedIds)) {
            allInsertedIds.push(...res.insertedIds);
          }
          if (res.failedItems && Array.isArray(res.failedItems)) {
            allFailedItems.push(...res.failedItems);
          }
        } catch (apiErr: any) {
          validEncryptedItems.forEach((it) => {
            allFailedItems.push({
              name: it.name,
              reason: apiErr?.message || "Server import batch failed",
            });
          });
        }
      }

      if (onProgress) {
        onProgress(Math.round(((i + chunk.length) / itemsToImport.length) * 100));
      }
    }

    // Refresh store items safely
    try {
      await get().fetchItems();
    } catch (refreshErr) {
      console.warn("[VaultStore] Failed to fetch items after import:", refreshErr);
    }

    return {
      inserted: totalInserted,
      updated: totalUpdated,
      insertedIds: allInsertedIds,
      failedItems: allFailedItems,
    };
  },
}));

/** Ingests any passkeys created externally via Android Credential Manager, encrypts them, and saves to vault. */
async function ingestPendingPasskeys(knownCredIds?: Set<string>) {
  const { cryptoKey, isOnline, isUnlocked, accountUser } = useVaultStore.getState();
  if (!cryptoKey || !isUnlocked || !isOnline) return;

  const capturedGen = syncSessionGen;
  const capturedAccountId = accountUser?.id ?? null;

  try {
    const pending = await getPendingPasskeys(capturedAccountId ?? "");
    if (!pending || pending.length === 0) return;

    const acknowledgedIds: string[] = [];

    for (const p of pending) {
      const liveState = useVaultStore.getState();
      if (
        capturedGen !== syncSessionGen ||
        !liveState.isUnlocked ||
        (liveState.accountUser?.id ?? null) !== capturedAccountId
      ) {
        return;
      }

      if (!p.passkeyCredentialId) continue;
      const targetIdNorm = p.passkeyCredentialId.trim().replace(/=+$/, "").replace(/-/g, "+").replace(/_/g, "/");
      const alreadyInVault = knownCredIds?.has(targetIdNorm);

      if (!alreadyInVault) {
        console.log(`[VaultStore] Ingesting pending passkey for ${p.username} on ${p.passkeyRpId}`);
        const name = p.name || (p.username ? `${p.username} (${p.passkeyRpId || "Passkey"})` : (p.passkeyRpId || "Passkey"));
        const payload = {
          name,
          template: "login" as Template,
          username: p.username || "",
          password: "",
          url: p.passkeyRpId ? `https://${p.passkeyRpId}` : "",
          isPasskey: true,
          passkeyRpId: p.passkeyRpId || "",
          passkeyCredentialId: p.passkeyCredentialId,
          passkeyUserHandle: p.passkeyUserHandle || "",
          passkeyPrivateKey: p.passkeyPrivateKey || "",
          passkeySignCount: p.passkeySignCount || 0,
          passkeyTransports: p.passkeyTransports || ["internal"],
          passkeyCreatedAt: new Date().toISOString(),
        };

        try {
          const created = await useVaultStore.getState().createItem({
            name,
            template: "login",
            domain: p.passkeyRpId || undefined,
            tags: ["passkey"],
            unencryptedPayload: payload,
          });
          const afterState = useVaultStore.getState();
          if (
            capturedGen === syncSessionGen &&
            afterState.isUnlocked &&
            (afterState.accountUser?.id ?? null) === capturedAccountId &&
            created &&
            created.id
          ) {
            acknowledgedIds.push(p.id);
            if (p.passkeyCredentialId) acknowledgedIds.push(p.passkeyCredentialId);
            knownCredIds?.add(targetIdNorm);
          }
        } catch (createErr) {
          console.warn("[VaultStore] Failed to auto-create vault item for pending passkey:", createErr);
        }
      } else {
        // Already in vault, simply acknowledge
        acknowledgedIds.push(p.id);
        if (p.passkeyCredentialId) acknowledgedIds.push(p.passkeyCredentialId);
      }
    }

    const finalState = useVaultStore.getState();
    if (
      acknowledgedIds.length > 0 &&
      capturedGen === syncSessionGen &&
      finalState.isUnlocked &&
      (finalState.accountUser?.id ?? null) === capturedAccountId
    ) {
      await acknowledgePendingPasskeys(acknowledgedIds, capturedAccountId ?? "");
    }
  } catch (err) {
    console.warn("[VaultStore] Failed to ingest pending passkeys:", err);
  }
}

let syncSessionGen = 0;
let ingestLoginsInFlight: Promise<void> | null = null;

function buildLoginSignature(domain: string | undefined, username: string | undefined, password: string): string {
  const domainNorm = (domain || "").trim().toLowerCase();
  const userExact = (username || "").trim();
  return JSON.stringify([domainNorm, userExact, password]);
}

/** Ingests any logins captured by Android Autofill SaveRequest, encrypts them, and saves to vault. */
async function ingestPendingLogins(knownLoginSignatures?: Set<string>): Promise<void> {
  if (ingestLoginsInFlight) {
    return ingestLoginsInFlight;
  }

  const run = async () => {
    const { cryptoKey, isOnline, isUnlocked, accountUser } = useVaultStore.getState();
    if (!cryptoKey || !isUnlocked || !isOnline) return;

    const capturedGen = syncSessionGen;
    const capturedAccountId = accountUser?.id ?? null;

    try {
      const pending = await getPendingLogins(capturedAccountId ?? "");
      if (!pending || pending.length === 0) return;

      const acknowledgedIds: string[] = [];

      for (const entry of pending) {
        const liveState = useVaultStore.getState();
        if (
          capturedGen !== syncSessionGen ||
          !liveState.isUnlocked ||
          (liveState.accountUser?.id ?? null) !== capturedAccountId
        ) {
          return;
        }

        if (!entry.password) continue;
        const sig = buildLoginSignature(entry.domain, entry.username, entry.password);

        if (knownLoginSignatures?.has(sig)) {
          acknowledgedIds.push(entry.id);
          continue;
        }

        const rawDomain = (entry.domain || "").trim();
        const isAndroidApp = rawDomain.toLowerCase().startsWith("androidapp:");
        const url = rawDomain && !isAndroidApp
          ? (rawDomain.startsWith("http://") || rawDomain.startsWith("https://") ? rawDomain : `https://${rawDomain}`)
          : "";
        const name = entry.name || (isAndroidApp ? rawDomain.slice("androidapp:".length) : rawDomain) || "Saved Login";

        try {
          const created = await useVaultStore.getState().createItem({
            name,
            template: "login",
            domain: rawDomain || undefined,
            unencryptedPayload: {
              name,
              template: "login" as Template,
              username: entry.username || "",
              password: entry.password,
              url,
            },
          });
          const afterState = useVaultStore.getState();
          if (
            capturedGen === syncSessionGen &&
            afterState.isUnlocked &&
            (afterState.accountUser?.id ?? null) === capturedAccountId &&
            created &&
            created.id
          ) {
            acknowledgedIds.push(entry.id);
            knownLoginSignatures?.add(sig);
          }
        } catch (createErr) {
          console.warn("[VaultStore] Failed to save pending autofill login:", createErr);
        }
      }

      const finalState = useVaultStore.getState();
      if (
        acknowledgedIds.length > 0 &&
        capturedGen === syncSessionGen &&
        finalState.isUnlocked &&
        (finalState.accountUser?.id ?? null) === capturedAccountId
      ) {
        await acknowledgePendingLogins(acknowledgedIds, capturedAccountId ?? "");
      }
    } catch (err) {
      console.warn("[VaultStore] Failed to ingest pending logins:", err);
    }
  };

  ingestLoginsInFlight = run().finally(() => {
    ingestLoginsInFlight = null;
  });
  return ingestLoginsInFlight;
}

/** Decrypts active login entries in background and syncs credentials to native AutofillCredentialStore. */
async function syncAutofillStore() {
  const { items, cryptoKey } = useVaultStore.getState();
  if (!cryptoKey) return;

  const sessionGen = syncSessionGen;
  const timeoutStr = await AsyncStorage.getItem("vaultr_auto_lock_timeout");
  const parsedTimeout = timeoutStr !== null ? Number.parseInt(timeoutStr, 10) : Number.NaN;
  const timeoutMinutes = Number.isNaN(parsedTimeout) ? 5 : parsedTimeout;

  const loginItems = items.filter((i) => {
    if (i.deletedAt) return false;
    const tmpl = i.template || "login";
    return tmpl === "login" || (i as any).isPasskey || Boolean(i.tags?.includes("passkey"));
  });
  const datasets: any[] = [];
  const knownPasskeyCredIds = new Set<string>();
  const knownLoginSignatures = new Set<string>();

  for (const item of loginItems) {
    try {
      const raw = await decrypt(cryptoKey, item.encryptedBlob);
      const p = JSON.parse(raw);
      const isPasskey = Boolean(p.isPasskey || p.passkeyCredentialId || (item as any).isPasskey || item.tags?.includes("passkey"));
      if (p.passkeyCredentialId) {
        knownPasskeyCredIds.add(p.passkeyCredentialId.trim().replace(/=+$/, "").replace(/-/g, "+").replace(/_/g, "/"));
      }

      if (p.username || p.password || isPasskey) {
        const rawUrls: string[] = [];
        if (p.url && typeof p.url === "string") rawUrls.push(p.url);
        if (item.domain && typeof item.domain === "string") rawUrls.push(item.domain);
        if (p.urls && Array.isArray(p.urls)) {
          p.urls.forEach((u: any) => {
            if (u && typeof u === "string") rawUrls.push(u);
          });
        }

        let domain = item.domain || p.url || "";
        if (domain.startsWith("http://") || domain.startsWith("https://")) {
          try {
            domain = new URL(domain).hostname;
          } catch {}
        }

        let passkeyRpId = p.passkeyRpId || domain || item.domain || "";
        if (passkeyRpId.startsWith("http://") || passkeyRpId.startsWith("https://")) {
          try {
            passkeyRpId = new URL(passkeyRpId).hostname;
          } catch {}
        }

        if (p.password) {
          knownLoginSignatures.add(buildLoginSignature(domain, p.username, p.password));
        }

        datasets.push({
          id: item.id,
          name: item.name,
          domain,
          username: p.username || "",
          password: p.password || "",
          urls: Array.from(new Set(rawUrls)).filter(Boolean),
          isPasskey,
          passkeyRpId,
          passkeyCredentialId: p.passkeyCredentialId || "",
          passkeyUserHandle: p.passkeyUserHandle || "",
          passkeyPrivateKey: p.passkeyPrivateKey || "",
          passkeySignCount: p.passkeySignCount || 0,
          passkeyTransports: Array.isArray(p.passkeyTransports) ? p.passkeyTransports : ["internal"],
        });
      }
    } catch {}
  }

  // Ingest passkeys and saved logins captured natively while app was idle
  await ingestPendingPasskeys(knownPasskeyCredIds);
  await ingestPendingLogins(knownLoginSignatures);

  // Abort publishing to native autofill if vault locked/changed session while awaiting ingestion
  const latestState = useVaultStore.getState();
  if (sessionGen !== syncSessionGen || !latestState.isUnlocked || !latestState.cryptoKey) {
    return;
  }

  await syncAutofillCredentials(datasets, timeoutMinutes, latestState.accountUser?.id ?? "");
}


