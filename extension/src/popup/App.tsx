import React, { useState, useEffect, useMemo, useCallback } from "react";
import { VaultItem, isWebPageUrl } from "@vaultr/core";
import { UnlockScreen } from "./UnlockScreen";
import { VaultScreen } from "./VaultScreen";
import { GeneratorScreen } from "./GeneratorScreen";
import { SettingsScreen, applyPopupWidth, SettingsSubNav } from "./SettingsScreen";
import { NewEntryForm } from "./NewEntryForm";
import { PasskeyApprovalScreen } from "./PasskeyApprovalScreen";
import { Shield, Wand2, Settings, Lock, RefreshCw, ChevronLeft, ExternalLink } from "lucide-react";
import { getActiveWebTab } from "../services/tabs";
import {
  DEFAULT_SERVER_URL,
  normalizeServerUrlOrDefault,
  sanitizeAvatarUrl,
} from "../services/url-safety";
import "./popup.css";

export function resolveAvatarUrl(url?: string, serverUrl?: string) {
  return sanitizeAvatarUrl(url, serverUrl);
}

class ErrorBoundary extends React.Component<{children: React.ReactNode}, {hasError: boolean, error: Error | null}> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }
  render() {
    if (this.state.hasError) {
      return <div style={{ color: "red", padding: 20, background: "#000", height: "100%", width: "100%", whiteSpace: "pre-wrap" }}>{this.state.error?.stack}</div>;
    }
    return this.props.children;
  }
}

type Tab = "vault" | "generator" | "settings";

export interface AccountInfo {
  email?: string;
  name?: string;
  image?: string | null;
}

export function App() {
  const searchParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const modeParam = searchParams?.get("mode") || "";
  const passkeyRequestId = searchParams?.get("requestId") || "";
  if (modeParam === "passkey" && passkeyRequestId) {
    return <PasskeyApprovalScreen requestId={passkeyRequestId} />;
  }

  const isPopout = modeParam === "popout";
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [serverUrl, setServerUrl] = useState(DEFAULT_SERVER_URL);
  const [items, setItems] = useState<VaultItem[]>([]);
  const [folders, setFolders] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<Tab>("vault");
  const [settingsSubNav, setSettingsSubNav] = useState<SettingsSubNav | null>(null);
  const [loading, setLoading] = useState(true);
  const [accountInfo, setAccountInfo] = useState<AccountInfo>({});
  const [theme, setTheme] = useState<"dark" | "light" | "midnight">("dark");

  // Overlay forms
  const [isNewEntryOpen, setIsNewEntryOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<{
    id: string;
    name: string;
    folder?: string;
    tags?: string[];
    template: any;
    payload: any;
    favorite?: boolean;
  } | null>(null);

  const clearUnlockedState = useCallback(() => {
    setIsUnlocked(false);
    setItems([]);
    setFolders([]);
    setAccountInfo({});
    setIsNewEntryOpen(false);
    setEditingItem(null);
    setSettingsSubNav(null);
    setActiveTab("vault");
  }, []);

  const combinedFolders = useMemo(() => {
    const set = new Set<string>(folders);
    items.forEach((i) => {
      if (i.folder) set.add(i.folder);
    });
    return Array.from(set).sort();
  }, [folders, items]);

  const revalidateLockStatus = useCallback(() => {
    if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) return;
    chrome.runtime.sendMessage({ type: "GET_STATUS" }, (res) => {
      if (chrome.runtime.lastError || !res) {
        clearUnlockedState();
        return;
      }
      if (!res.isUnlocked) {
        clearUnlockedState();
      }
      if (res.serverUrl) {
        setServerUrl(normalizeServerUrlOrDefault(res.serverUrl));
      }
    });
  }, [clearUnlockedState]);

  useEffect(() => {
    if (isPopout) {
      document.documentElement.setAttribute("data-mode", "popout");
    }
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.get(["vaultr_popup_width", "vaultr_theme", "vaultr_show_animations"], (res) => {
        if (res?.vaultr_popup_width) {
          applyPopupWidth(res.vaultr_popup_width);
        }
        if (res?.vaultr_theme) {
          setTheme(res.vaultr_theme);
          document.documentElement.setAttribute("data-theme", res.vaultr_theme);
        } else {
          document.documentElement.setAttribute("data-theme", "dark");
        }
        if (res?.vaultr_show_animations === false) {
          document.documentElement.setAttribute("data-animations", "disabled");
        } else {
          document.documentElement.removeAttribute("data-animations");
        }
      });
    }

    chrome.runtime.sendMessage({ type: "GET_STATUS" }, (res) => {
      if (chrome.runtime.lastError) { setLoading(false); return; }
      if (res) {
        setIsUnlocked(Boolean(res.isUnlocked));
        setServerUrl(normalizeServerUrlOrDefault(res.serverUrl));
        if (res.isUnlocked) {
          fetchItems();
          fetchAccountInfo();
        } else {
          clearUnlockedState();
        }
      }
      setLoading(false);
    });

    const handleRuntimeMessage = (msg: any) => {
      if (msg?.type === "VAULT_LOCKED") {
        clearUnlockedState();
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        revalidateLockStatus();
      }
    };

    chrome.runtime?.onMessage?.addListener?.(handleRuntimeMessage);
    window.addEventListener("focus", revalidateLockStatus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      chrome.runtime?.onMessage?.removeListener?.(handleRuntimeMessage);
      window.removeEventListener("focus", revalidateLockStatus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isPopout, clearUnlockedState, revalidateLockStatus]);

  const fetchItems = () => {
    chrome.runtime.sendMessage({ type: "GET_ITEMS" }, (res) => {
      if (chrome.runtime.lastError) return;
      if (res?.error === "Vault is locked") {
        clearUnlockedState();
        return;
      }
      if (res?.items) {
        setItems(res.items);
      }
    });
    chrome.runtime.sendMessage({ type: "GET_FOLDERS" }, (res) => {
      if (chrome.runtime.lastError) return;
      if (res?.folders) {
        const mappedFolders = res.folders.map((f: any) => typeof f === "string" ? f : f.name);
        setFolders(mappedFolders);
      }
    });
  };

  const fetchAccountInfo = () => {
    chrome.runtime.sendMessage({ type: "GET_ACCOUNT_INFO" }, (res) => {
      if (chrome.runtime.lastError) return;
      if (res?.account === null) {
        clearUnlockedState();
        return;
      }
      if (res?.account) {
        setAccountInfo(res.account);
      }
    });
  };

  const handleUnlock = (password: string): Promise<void> =>
    new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({ type: "UNLOCK", masterPassword: password }, (res) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message || "Failed to communicate with extension"));
          return;
        }
        if (res?.success) {
          setIsUnlocked(true);
          if (res.items && Array.isArray(res.items)) {
            setItems(res.items);
          }
          if (res.account && typeof res.account === "object") {
            setAccountInfo(res.account);
          }
          fetchItems();
          fetchAccountInfo();
          resolve();
        } else {
          reject(new Error(res?.error || "Incorrect master password"));
        }
      });
    });

  const handleLock = () => {
    clearUnlockedState();
    chrome.runtime.sendMessage({ type: "LOCK" }, () => {
      void chrome.runtime.lastError;
    });
  };

  const handleUpdateServerUrl = (url: string): Promise<void> =>
    new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: "SET_SERVER_URL", serverUrl: url }, (res) => {
        if (chrome.runtime.lastError) {
          resolve();
          return;
        }
        if (res?.serverUrl) {
          setServerUrl(normalizeServerUrlOrDefault(res.serverUrl));
        } else {
          setServerUrl(normalizeServerUrlOrDefault(url));
        }
        if (res?.locked) {
          clearUnlockedState();
        }
        resolve();
      });
    });

  const handleThemeChange = (newTheme: "dark" | "light" | "midnight") => {
    setTheme(newTheme);
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-theme", newTheme);
    }
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.set({ vaultr_theme: newTheme });
    }
  };

  const handleDecryptItem = (encryptedBlobOrItem: string | { id?: string; encryptedBlob?: string }, itemId?: string): Promise<any> =>
    new Promise((resolve, reject) => {
      let blob = "";
      let id = itemId;

      if (typeof encryptedBlobOrItem === "object" && encryptedBlobOrItem !== null) {
        blob = encryptedBlobOrItem.encryptedBlob || "";
        id = encryptedBlobOrItem.id || itemId;
      } else {
        blob = encryptedBlobOrItem;
      }

      chrome.runtime.sendMessage({ type: "DECRYPT_ITEM", encryptedBlob: blob, itemId: id }, (res) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message || "Failed to decrypt item"));
          return;
        }
        if (res?.error === "Vault is locked") {
          clearUnlockedState();
          reject(new Error("Vault is locked"));
          return;
        }
        const payload = res?.decrypted ?? res?.payload;
        if (payload) {
          resolve(payload);
        } else {
          reject(new Error(res?.error || "Failed to decrypt item"));
        }
      });
    });

  const handlePopOut = () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const activeTabId = tabs[0]?.id;
      chrome.runtime.sendMessage({ type: "OPEN_POPOUT", tabId: activeTabId }, () => {
        window.close();
      });
    });
  };

  const handleAutofill = async (cred: { username?: string; password?: string; name?: string }) => {
    const status = await new Promise<{ isUnlocked?: boolean } | null>((resolve) => {
      chrome.runtime.sendMessage({ type: "GET_STATUS" }, (res) => {
        if (chrome.runtime.lastError || !res) {
          resolve(null);
          return;
        }
        resolve(res);
      });
    });
    if (!status?.isUnlocked) {
      clearUnlockedState();
      return;
    }

    const tab = await getActiveWebTab();
    if (tab?.id) {
      chrome.tabs.sendMessage(tab.id, { type: "AUTOFILL_CREDENTIAL", credential: cred }, () => {
        void chrome.runtime.lastError;
      });
      if (isPopout && tab.windowId) {
        chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
      }
    }
    if (!isPopout) {
      window.close();
    }
  };

  const handleSaveItem = async (
    name: string,
    template: any,
    folder: string,
    tags: string[],
    payload: any,
    editId?: string,
    favorite?: boolean
  ) => {
    const type = editId ? "UPDATE_ITEM" : "SAVE_ITEM";
    const msg = editId
      ? { type, id: editId, name, template, folder, tags, payload, favorite }
      : { type, name, template, folder, tags, payload, favorite };

    return new Promise<void>((resolve, reject) => {
      chrome.runtime.sendMessage(msg, (res) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message || "Failed to save item"));
          return;
        }
        if (res?.success) {
          fetchItems();
          setIsNewEntryOpen(false);
          setEditingItem(null);
          resolve();
        } else {
          reject(new Error(res?.error || "Failed to save item"));
        }
      });
    });
  };

  const handleDeleteItem = async (id: string) => {
    return new Promise<void>((resolve) => {
      chrome.runtime.sendMessage({ type: "DELETE_ITEM", id }, () => {
        if (chrome.runtime.lastError) {
          resolve();
          return;
        }
        fetchItems();
        resolve();
      });
    });
  };

  const handleEditTrigger = async (item: VaultItem, decryptedPayload: any) => {
    setEditingItem({
      id: item.id,
      name: item.name,
      folder: item.folder ?? undefined,
      tags: item.tags,
      template: item.template || "login",
      payload: decryptedPayload,
      favorite: item.favorite,
    });
  };

  const handleRefresh = () => {
    fetchItems();
    fetchAccountInfo();
  };

  const initials = accountInfo.name
    ? accountInfo.name.slice(0, 2).toUpperCase()
    : accountInfo.email
    ? accountInfo.email.slice(0, 2).toUpperCase()
    : "VA";

  if (loading) {
    return (
      <div className="screen" style={{ justifyContent: "center", alignItems: "center" }}>
        <span className="spinner" style={{ width: 20, height: 20 }} />
      </div>
    );
  }

  if (!isUnlocked) {
    return (
      <UnlockScreen
        serverUrl={serverUrl}
        userEmail={accountInfo.email}
        onUnlock={handleUnlock}
        theme={theme}
        isPopout={isPopout}
        onPopOut={handlePopOut}
      />
    );
  }

  const handleToggleFavorite = (id: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, favorite: !item.favorite } : item))
    );
    chrome.runtime.sendMessage({ type: "TOGGLE_FAVORITE", id }, (res) => {
      if (chrome.runtime.lastError) return;
      if (res?.success) {
        fetchItems();
      }
    });
  };

  const avatarUri = resolveAvatarUrl(accountInfo.image || (accountInfo as any).avatarUrl, serverUrl);
  const isSettingsSubpage = activeTab === "settings" && settingsSubNav !== null && !!settingsSubNav.title;

  return (
    <div className="screen">
      {/* Header */}
      <div className="header">
        {isSettingsSubpage && settingsSubNav ? (
          <div className="header-subpage-nav">
            <button
              type="button"
              className="settings-folder-back-btn"
              onClick={settingsSubNav.onBack}
              title={settingsSubNav.backTooltip || "Back"}
            >
              <ChevronLeft size={18} />
            </button>
            <span className="header-subpage-title">
              {settingsSubNav.title}
            </span>
          </div>
        ) : (
          <div className="header-brand">
            <img
              src={theme === "light" ? "brand/vaultr-full-light-transparent.png" : "brand/vaultr-full-dark-transparent.png"}
              alt="Vaultr"
              style={{ height: 20, width: "auto", objectFit: "contain", opacity: 0.9 }}
            />
          </div>
        )}
        <div className="header-actions">
          {!isPopout && (
            <button
              className="detail-action-btn"
              onClick={handlePopOut}
              title="Pop out into new window"
            >
              <ExternalLink size={14} />
            </button>
          )}
          {/* Refresh */}
          <button
            className="detail-action-btn"
            onClick={isSettingsSubpage && settingsSubNav?.onRefresh ? settingsSubNav.onRefresh : handleRefresh}
            disabled={isSettingsSubpage && settingsSubNav?.isRefreshing}
            title={isSettingsSubpage && settingsSubNav?.folder === "sessions" ? "Refresh Sessions" : "Sync Vault"}
          >
            <RefreshCw size={14} className={isSettingsSubpage && settingsSubNav?.isRefreshing ? "animate-spin" : ""} />
          </button>
          {/* Lock */}
          <button className="detail-action-btn" onClick={handleLock} title="Lock Vault">
            <Lock size={14} />
          </button>
          {/* Avatar Linking to Settings Tab */}
          <button
            style={{ background: "none", border: "none", cursor: "pointer", marginLeft: 4 }}
            onClick={() => {
              if (activeTab === "settings" && settingsSubNav) {
                settingsSubNav.onBack();
              } else {
                setActiveTab("settings");
              }
            }}
            title={isSettingsSubpage ? "Back to Settings" : "Account Settings"}
          >
            {avatarUri ? (
              <div className="avatar-circle">
                <img src={avatarUri} alt="" />
              </div>
            ) : (
              <div className="avatar-circle">{initials}</div>
            )}
          </button>
        </div>
      </div>

      {/* Main Tabs Container */}
      <div style={{ flex: 1, minHeight: 0, overflow: "hidden", display: "flex", flexDirection: "column", position: "relative" }}>
        {activeTab === "vault" && (
          <div key="vault" className="animate-screen-enter" style={{ flex: 1, minHeight: 0, overflow: "hidden", display: "flex", flexDirection: "column" }}>
            <VaultScreen
              items={items}
              folders={folders}
              onDecryptItem={(blob) => handleDecryptItem(blob)}
              onAutofill={handleAutofill}
              onEditItem={handleEditTrigger}
              onDeleteItem={handleDeleteItem}
              onToggleFavorite={handleToggleFavorite}
              onAddNew={() => setIsNewEntryOpen(true)}
            />
          </div>
        )}
        {activeTab === "generator" && (
          <div key="generator" className="animate-screen-enter" style={{ flex: 1, minHeight: 0, overflow: "hidden", display: "flex", flexDirection: "column" }}>
            <GeneratorScreen />
          </div>
        )}
        {activeTab === "settings" && (
          <div key="settings" style={{ flex: 1, minHeight: 0, overflow: "hidden", display: "flex", flexDirection: "column" }}>
            <SettingsScreen
              serverUrl={serverUrl}
              accountInfo={accountInfo}
              onUpdateServerUrl={handleUpdateServerUrl}
              onLock={handleLock}
              currentTheme={theme}
              onThemeChange={handleThemeChange}
              onSubNavChange={setSettingsSubNav}
            />
          </div>
        )}

        {/* Slide-up overlays */}
        {(isNewEntryOpen || editingItem) && (
          <div
            className="animate-slide-up"
            style={{ position: "fixed", inset: 0, zIndex: 9999, background: "var(--bg)", display: "flex", flexDirection: "column", overflow: "hidden" }}
          >
            <ErrorBoundary>
              <NewEntryForm
                folders={combinedFolders}
                onSave={handleSaveItem}
                onCancel={() => {
                  setIsNewEntryOpen(false);
                  setEditingItem(null);
                }}
                initialData={editingItem || undefined}
              />
            </ErrorBoundary>
          </div>
        )}
      </div>

      {/* Bottom Nav */}
      <div className="bottom-nav">
        <button
          className={`nav-btn${activeTab === "vault" ? " active" : ""}`}
          onClick={() => setActiveTab("vault")}
        >
          <Shield size={16} />
          <span>Vault</span>
        </button>
        <button
          className={`nav-btn${activeTab === "generator" ? " active" : ""}`}
          onClick={() => setActiveTab("generator")}
        >
          <Wand2 size={16} />
          <span>Generate</span>
        </button>
        <button
          className={`nav-btn${activeTab === "settings" ? " active" : ""}`}
          onClick={() => {
            if (activeTab === "settings" && settingsSubNav) {
              settingsSubNav.onBack();
            } else {
              setActiveTab("settings");
            }
          }}
        >
          <Settings size={16} />
          <span>Settings</span>
        </button>
      </div>
    </div>
  );
}
