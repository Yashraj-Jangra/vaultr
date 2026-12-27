import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Lock,
  Info,
  ExternalLink,
  ChevronRight,
  ChevronDown,
  Eye,
  EyeOff,
  Loader2,
  BookOpen,
  History,
  Shield,
  ShieldCheck,
  LifeBuoy,
  FileText,
  Globe,
  Fingerprint,
  KeyRound,
  Copy,
  Check,
  Monitor,
  Smartphone,
  Trash2,
  RefreshCw,
  Clock,
  LogIn,
  AlertCircle,
  Maximize2,
  Hash,
  Palette,
  Sparkles,
  Moon,
  Sun,
  Download,
  CheckCircle2,
} from "lucide-react";
import { AccountInfo, resolveAvatarUrl } from "./App";
import { sanitizeServerUrl } from "../services/url-safety";
import {
  VAULTR_EDITION,
  VAULTR_VERSION,
  VAULTR_BUILD_NUMBER,
  VAULTR_BUILD_CHANNEL,
  VAULTR_CRYPTO_SPEC,
  VAULTR_GITHUB_RELEASES_URL,
  VAULTR_SESSION_DURATION_DAYS,
  VAULTR_UPDATE_CHECK_COOLDOWN_MS,
  GithubReleaseInfo,
  checkGithubReleaseUpdate,
  formatReleaseAssetSize,
  isNewerVersion,
  isTrustedGithubReleaseUrl,
  isPlatformAuthenticatorAvailable,
  enrollBiometricUnlock,
} from "@vaultr/core";
import { PinPad } from "./PinPad";
import {
  isPinSet,
  getPinLength,
  setupPin,
  clearPin,
} from "../services/pin";

export type PopupWidth = "normal" | "wide" | "wider" | "extended";

export const POPUP_SIZE_MAP: Record<PopupWidth, { width: number; height: number }> = {
  normal: { width: 380, height: 560 },
  wide: { width: 460, height: 560 },
  wider: { width: 540, height: 560 },
  extended: { width: 620, height: 600 },
};

export const POPUP_WIDTH_MAP: Record<PopupWidth, number> = {
  normal: 380,
  wide: 460,
  wider: 540,
  extended: 620,
};

export function applyPopupWidth(width: PopupWidth | string) {
  const size = POPUP_SIZE_MAP[width as PopupWidth] || POPUP_SIZE_MAP.normal;
  if (typeof document !== "undefined") {
    if (document.documentElement) {
      document.documentElement.style.width = `${size.width}px`;
      document.documentElement.style.height = `${size.height}px`;
      document.documentElement.setAttribute("data-popup-width", String(width));
    }
    if (document.body) {
      document.body.style.width = `${size.width}px`;
      document.body.style.height = `${size.height}px`;
    }
  }
}

export interface SettingsSubNav {
  folder: SettingsTab;
  title: string;
  onBack: () => void;
  backTooltip?: string;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

export const SETTINGS_FOLDER_TITLES: Record<SettingsTab, string> = {
  autofill: "Autofill & Integration",
  security: "Account Security",
  themes: "Themes & Appearance",
  about: "About VaultR",
  change_password: "Change Master Password",
  sessions: "Active Sessions",
};

interface SettingsScreenProps {
  serverUrl: string;
  accountInfo: AccountInfo;
  onUpdateServerUrl: (url: string) => Promise<void>;
  onLock: () => void;
  currentTheme?: "dark" | "light" | "midnight";
  onThemeChange?: (theme: "dark" | "light" | "midnight") => void;
  onSubNavChange?: (nav: SettingsSubNav | null) => void;
}

interface SessionData {
  sessionId: string;
  isCurrent: boolean;
  deviceName: string;
  browser: string;
  os: string;
  isMobile?: boolean;
  clientType?: "mobile_app" | "mobile_browser" | "desktop_web";
  ipAddress: string | null;
  country: string | null;
  city: string | null;
  lastActiveAt: string | null;
  createdAt: string;
  expiresAt: string;
}

function relativeTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (diffSec < 60) return "Just now";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return `${Math.floor(diffSec / 86400)}d ago`;
  } catch {
    return "—";
  }
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

function PasswordField({
  value,
  onChange,
  placeholder,
  disabled,
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder: string;
  disabled?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <div style={{ position: "relative", width: "100%" }}>
      <input
        type={show ? "text" : "password"}
        className="form-input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        style={{
          width: "100%",
          height: 36,
          fontSize: 12,
          paddingRight: 32,
          fontFamily: show ? "inherit" : "monospace",
        }}
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={() => setShow(!show)}
        style={{
          position: "absolute",
          right: 6,
          top: "50%",
          transform: "translateY(-50%)",
          background: "none",
          border: "none",
          padding: 4,
          cursor: "pointer",
          color: "var(--neutral-500)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {show ? <EyeOff size={13} /> : <Eye size={13} />}
      </button>
    </div>
  );
}

function getPasswordStrength(pwd: string): { label: string; score: number; color: string } {
  if (!pwd) return { label: "", score: 0, color: "var(--neutral-700)" };
  if (pwd.length < 8) {
    return { label: "Too short (min 8 characters)", score: 1, color: "#f87171" };
  }
  let score = 1;
  if (pwd.length >= 12) score++;
  if (/[0-9]/.test(pwd)) score++;
  if (/[^A-Za-z0-9]/.test(pwd)) score++;
  if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score++;

  if (score <= 2) {
    return { label: "Weak", score: 2, color: "#f87171" };
  }
  if (score === 3) {
    return { label: "Fair", score: 3, color: "#fbbf24" };
  }
  if (score === 4) {
    return { label: "Good", score: 4, color: "#38bdf8" };
  }
  return { label: "Strong", score: 4, color: "#10b981" };
}

export type SettingsTab = "autofill" | "security" | "themes" | "about" | "change_password" | "sessions";

export function SettingsScreen({
  serverUrl,
  accountInfo,
  onUpdateServerUrl,
  onLock,
  currentTheme = "dark",
  onThemeChange,
  onSubNavChange,
}: SettingsScreenProps) {
  // Folder state: null means root mobile folder list; otherwise the active folder view
  const [activeFolder, setActiveFolder] = useState<SettingsTab | null>(null);
  const [prevFolder, setPrevFolder] = useState<SettingsTab | null>(null);
  const [animKey, setAnimKey] = useState(0);

  const activeFolderRef = useRef<SettingsTab | null>(activeFolder);
  activeFolderRef.current = activeFolder;
  const prevFolderRef = useRef<SettingsTab | null>(prevFolder);
  prevFolderRef.current = prevFolder;

  const navigateToFolder = (folder: SettingsTab) => {
    setPrevFolder(activeFolder);
    setAnimKey((k) => k + 1);
    setActiveFolder(folder);
    if (folder === "sessions") {
      loadSessions();
    }
  };

  const navigateBack = useCallback(() => {
    setAnimKey((k) => k + 1);
    const curr = activeFolderRef.current;
    const prev = prevFolderRef.current;
    if (curr === "change_password" || curr === "sessions") {
      setActiveFolder(prev === "security" ? "security" : null);
    } else {
      setActiveFolder(null);
    }
  }, []);

  // Autofill section state (all default ON)
  const [autofillEnabled, setAutofillEnabled] = useState(true);
  const [autofillSubmit, setAutofillSubmit] = useState(true);
  const [autoCopy2fa, setAutoCopy2fa] = useState(true);
  const [subdomainMatching, setSubdomainMatching] = useState(true);
  const [promptSave, setPromptSave] = useState(true);
  const [promptUpdate, setPromptUpdate] = useState(true);
  const [browserOverrideActive, setBrowserOverrideActive] = useState(false);
  const [browserOverrideSupported, setBrowserOverrideSupported] = useState(true);
  const [isEdgeBrowser, setIsEdgeBrowser] = useState(() => {
    return typeof navigator !== "undefined" && /Edg\//i.test(navigator.userAgent);
  });
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Security section state
  const [autoLockMinutes, setAutoLockMinutes] = useState("15");
  const [passkeysEnabled, setPasskeysEnabled] = useState(true);
  const [biometricsSupported, setBiometricsSupported] = useState(false);
  const [biometricsEnrolled, setBiometricsEnrolled] = useState(false);
  const [bioEnrolling, setBioEnrolling] = useState(false);
  const [bioError, setBioError] = useState("");
  const [showPasswordPrompt, setShowPasswordPrompt] = useState(false);
  const [promptPassword, setPromptPassword] = useState("");

  // Change Master Password state
  const [oldPw, setOldPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwChanging, setPwChanging] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const pwStrength = getPasswordStrength(newPw);

  // Sessions & Devices state
  const [sessions, setSessions] = useState<SessionData[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsError, setSessionsError] = useState("");
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokingAll, setRevokingAll] = useState(false);
  const [confirmRevokeAll, setConfirmRevokeAll] = useState(false);

  // Quick PIN state
  const [pinEnabled, setPinEnabled] = useState(false);
  const [pinLength, setPinLength] = useState(4);
  const [showPinSetupModal, setShowPinSetupModal] = useState(false);
  const [pinSetupStep, setPinSetupStep] = useState<"prompt_password" | "choose_pin" | "confirm_pin">("choose_pin");
  const [pinActivePassword, setPinActivePassword] = useState("");
  const [pinPromptPw, setPinPromptPw] = useState("");
  const [pinSetupLength, setPinSetupLength] = useState<4 | 6>(4);
  const [pinSetupFirst, setPinSetupFirst] = useState("");
  const [pinSetupConfirm, setPinSetupConfirm] = useState("");
  const [pinModalError, setPinModalError] = useState("");
  const [pinSetupSaving, setPinSetupSaving] = useState(false);
  const [pinVerifying, setPinVerifying] = useState(false);
  const [pinMsg, setPinMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const bioVerifyOpRef = useRef(0);
  const pinVerifyOpRef = useRef(0);

  useEffect(() => {
    return () => {
      bioVerifyOpRef.current += 1;
      pinVerifyOpRef.current += 1;
    };
  }, []);

  // Themes & Appearance state (all default ON)
  const [activeTheme, setActiveTheme] = useState<"dark" | "light" | "midnight">(currentTheme);
  const [popupWidth, setPopupWidth] = useState<PopupWidth>("normal");
  const [showBadgeCount, setShowBadgeCount] = useState(true);
  const [showAnimations, setShowAnimations] = useState(true);

  // About section state
  const [url, setUrl] = useState(serverUrl);
  const [saved, setSaved] = useState(false);
  const [urlError, setUrlError] = useState("");
  const [updateChecking, setUpdateChecking] = useState(false);
  const [latestRelease, setLatestRelease] = useState<GithubReleaseInfo | null>(null);
  const [updateLastChecked, setUpdateLastChecked] = useState<number | null>(null);
  const [updateEtag, setUpdateEtag] = useState<string | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const hasExtUpdate = Boolean(
    latestRelease &&
      isNewerVersion(latestRelease.tagName, VAULTR_VERSION, {
        allowPrerelease: VAULTR_BUILD_CHANNEL !== "stable",
      })
  );

  const runExtUpdateCheck = useCallback(
    async (force = false, cachedEtag?: string | null, cachedCheckedAt?: number | null) => {
      const effectiveCheckedAt = cachedCheckedAt ?? updateLastChecked;
      if (
        !force &&
        effectiveCheckedAt &&
        Date.now() - effectiveCheckedAt < VAULTR_UPDATE_CHECK_COOLDOWN_MS
      ) {
        return;
      }
      setUpdateChecking(true);
      setUpdateError(null);
      const res = await checkGithubReleaseUpdate({
        currentVersion: VAULTR_VERSION,
        etag: force ? null : cachedEtag ?? updateEtag,
        allowPrerelease: VAULTR_BUILD_CHANNEL !== "stable",
      });
      setUpdateChecking(false);

      if (res.status === "not-modified") {
        setUpdateLastChecked(res.checkedAt);
        if (typeof chrome !== "undefined" && chrome.storage?.local) {
          chrome.storage.local.get(["vaultr_ext_update_cache_v1"], (cur) => {
            chrome.storage.local.set({
              vaultr_ext_update_cache_v1: {
                ...(cur?.vaultr_ext_update_cache_v1 || {}),
                lastCheckedAt: res.checkedAt,
              },
            });
          });
        }
        return;
      }

      if (res.status === "update-available" || res.status === "up-to-date") {
        setLatestRelease(res.release);
        setUpdateLastChecked(res.checkedAt);
        if (res.etag) setUpdateEtag(res.etag);
        if (typeof chrome !== "undefined" && chrome.storage?.local) {
          chrome.storage.local.set({
            vaultr_ext_update_cache_v1: {
              lastCheckedAt: res.checkedAt,
              etag: res.etag || null,
              latestRelease: res.release,
            },
          });
        }
        return;
      }

      setUpdateError(res.message);
    },
    [updateLastChecked, updateEtag]
  );

  useEffect(() => {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.get(
        [
          "autofill_enabled",
          "vaultr_show_badge_count",
          "vaultr_subdomain_matching",
          "autofill_submit",
          "vaultr_prompt_save",
          "vaultr_prompt_update",
          "vaultr_show_animations",
          "vaultr_theme",
          "autolock_minutes",
          "vaultr_passkeys_enabled",
          "vaultr_biometric_enrolled",
          "vaultr_default_manager",
          "vaultr_autocopy_2fa",
          "vaultr_popup_width",
          "vaultr_ext_update_cache_v1",
        ],
        async (res) => {
          if (res.autofill_enabled !== undefined) setAutofillEnabled(res.autofill_enabled !== false);
          if (res.vaultr_show_badge_count !== undefined) setShowBadgeCount(res.vaultr_show_badge_count !== false);
          if (res.vaultr_subdomain_matching !== undefined) setSubdomainMatching(res.vaultr_subdomain_matching !== false);
          // Auto-submit form defaults to true
          if (res.autofill_submit !== undefined) setAutofillSubmit(res.autofill_submit !== false);
          else setAutofillSubmit(true);
          // Prompt save & update default to true
          if (res.vaultr_prompt_save !== undefined) setPromptSave(res.vaultr_prompt_save !== false);
          if (res.vaultr_prompt_update !== undefined) setPromptUpdate(res.vaultr_prompt_update !== false);
          // Show animations defaults to true
          if (res.vaultr_show_animations !== undefined) {
            const anim = res.vaultr_show_animations !== false;
            setShowAnimations(anim);
            if (!anim && typeof document !== "undefined") {
              document.documentElement.setAttribute("data-animations", "disabled");
            }
          }
          // Theme defaults to dark or stored theme
          if (res.vaultr_theme) {
            setActiveTheme(res.vaultr_theme);
            if (typeof document !== "undefined") {
              document.documentElement.setAttribute("data-theme", res.vaultr_theme);
            }
          }
          if (res.autolock_minutes !== undefined) setAutoLockMinutes(res.autolock_minutes);
          if (res.vaultr_passkeys_enabled !== undefined) setPasskeysEnabled(res.vaultr_passkeys_enabled);
          if (res.vaultr_biometric_enrolled !== undefined) setBiometricsEnrolled(res.vaultr_biometric_enrolled);
          if (res.vaultr_default_manager !== undefined) setBrowserOverrideActive(res.vaultr_default_manager);
          if (res.vaultr_autocopy_2fa !== undefined) setAutoCopy2fa(res.vaultr_autocopy_2fa !== false);
          if (res.vaultr_popup_width) {
            setPopupWidth(res.vaultr_popup_width as PopupWidth);
            applyPopupWidth(res.vaultr_popup_width as PopupWidth);
          }
          const updateCache = res.vaultr_ext_update_cache_v1 as
            | { lastCheckedAt?: number; etag?: string | null; latestRelease?: GithubReleaseInfo | null }
            | undefined;
          if (updateCache?.latestRelease) {
            setLatestRelease(updateCache.latestRelease);
          }
          if (typeof updateCache?.lastCheckedAt === "number") {
            setUpdateLastChecked(updateCache.lastCheckedAt);
          }
          if (updateCache?.etag) {
            setUpdateEtag(updateCache.etag);
          }
          runExtUpdateCheck(false, updateCache?.etag || null, updateCache?.lastCheckedAt || null);

          const avail = await isPlatformAuthenticatorAvailable();
          setBiometricsSupported(avail);

          const pinSet = await isPinSet();
          setPinEnabled(pinSet);
          if (pinSet) {
            const len = await getPinLength();
            setPinLength(len);
            setPinSetupLength(len === 6 ? 6 : 4);
          }
        }
      );

      if (chrome.runtime) {
        chrome.runtime.sendMessage({ type: "GET_BROWSER_OVERRIDE_STATUS" }, (status) => {
          if (chrome.runtime.lastError) return;
          if (status) {
            setBrowserOverrideSupported(status.supported !== false);
            if (status.isControlled !== undefined) {
              setBrowserOverrideActive(status.isControlled);
            }
            if (status.isEdge !== undefined) {
              setIsEdgeBrowser(status.isEdge);
            }
          }
        });

        loadSessions();
      }
    }
  }, []);

  const handleToggleBrowserOverride = (enabled: boolean) => {
    setBrowserOverrideActive(enabled);
    if (typeof chrome !== "undefined" && chrome.runtime) {
      chrome.runtime.sendMessage({ type: "SET_BROWSER_OVERRIDE", enabled }, (res) => {
        if (res?.isControlled !== undefined) {
          setBrowserOverrideActive(res.isControlled);
        }
      });
    }
  };

  const handleToggleAutoCopy2fa = (enabled: boolean) => {
    setAutoCopy2fa(enabled);
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.set({ vaultr_autocopy_2fa: enabled });
    }
  };

  const handleToggleAutofill = (enabled: boolean) => {
    setAutofillEnabled(enabled);
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.set({ autofill_enabled: enabled });
    }
  };

  const handleToggleShowBadgeCount = (enabled: boolean) => {
    setShowBadgeCount(enabled);
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.set({ vaultr_show_badge_count: enabled }, () => {
        chrome.runtime?.sendMessage?.({ type: "UPDATE_BADGES" }, () => {
          if (chrome.runtime?.lastError) {}
        });
      });
    }
  };

  const handleToggleSubdomainMatching = (enabled: boolean) => {
    setSubdomainMatching(enabled);
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.set({ vaultr_subdomain_matching: enabled });
    }
  };

  const handleToggleSubmit = (enabled: boolean) => {
    setAutofillSubmit(enabled);
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.set({ autofill_submit: enabled });
    }
  };

  const handleTogglePromptSave = (enabled: boolean) => {
    setPromptSave(enabled);
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.set({ vaultr_prompt_save: enabled });
    }
  };

  const handleTogglePromptUpdate = (enabled: boolean) => {
    setPromptUpdate(enabled);
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.set({ vaultr_prompt_update: enabled });
    }
  };

  const handleToggleShowAnimations = (enabled: boolean) => {
    setShowAnimations(enabled);
    if (typeof document !== "undefined") {
      if (enabled) {
        document.documentElement.removeAttribute("data-animations");
      } else {
        document.documentElement.setAttribute("data-animations", "disabled");
      }
    }
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.set({ vaultr_show_animations: enabled });
    }
  };

  const handleThemeSelect = (newTheme: "dark" | "light" | "midnight") => {
    setActiveTheme(newTheme);
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-theme", newTheme);
    }
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.set({ vaultr_theme: newTheme });
    }
    onThemeChange?.(newTheme);
  };

  const handleTogglePasskeys = (enabled: boolean) => {
    setPasskeysEnabled(enabled);
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.set({ vaultr_passkeys_enabled: enabled });
    }
  };

  const handleToggleBiometrics = async (enrolled: boolean) => {
    if (!enrolled) {
      setBiometricsEnrolled(false);
      setBioError("");
      if (typeof chrome !== "undefined" && chrome.storage?.local) {
        chrome.storage.local.set({ vaultr_biometric_enrolled: false, vaultr_biometric_cred_id: null });
      }
      return;
    }
    bioVerifyOpRef.current += 1;
    setBioEnrolling(false);
    setShowPasswordPrompt(true);
    setPromptPassword("");
    setBioError("");
  };

  const executeBiometricEnrollment = async (password: string) => {
    const opId = ++bioVerifyOpRef.current;
    setBioEnrolling(true);
    setBioError("");
    try {
      const verifyRes = await new Promise<{ valid?: boolean; error?: string }>((resolve) => {
        chrome.runtime.sendMessage({ type: "VERIFY_MASTER_PASSWORD", password }, (res) => {
          if (chrome.runtime.lastError) {
            resolve({ valid: false, error: chrome.runtime.lastError.message });
            return;
          }
          resolve(res || { valid: false });
        });
      });
      if (opId !== bioVerifyOpRef.current) return;

      if (!verifyRes?.valid) {
        setBioError(verifyRes?.error || "Incorrect master password.");
        return;
      }

      const cred = await enrollBiometricUnlock(password);
      if (opId !== bioVerifyOpRef.current) return;
      if (typeof chrome !== "undefined" && chrome.storage?.local) {
        await chrome.storage.local.set({
          vaultr_biometric_enrolled: true,
          vaultr_biometric_cred_id: cred.credentialId,
          vaultr_biometric_blob: {
            credentialId: cred.credentialId,
            encryptedPassword: cred.encryptedPassword,
            iv: cred.iv,
          },
        });
      }
      if (opId !== bioVerifyOpRef.current) return;
      setBiometricsEnrolled(true);
      setShowPasswordPrompt(false);
      setPromptPassword("");
    } catch (err: any) {
      if (opId !== bioVerifyOpRef.current) return;
      setBioError(err?.message || "Biometric authentication failed or was cancelled.");
    } finally {
      if (opId === bioVerifyOpRef.current) {
        setBioEnrolling(false);
      }
    }
  };

  const handleTogglePin = async (enable: boolean) => {
    if (!enable) {
      try {
        await clearPin();
        setPinEnabled(false);
        setPinMsg({ text: "Quick PIN disabled.", ok: true });
        setTimeout(() => setPinMsg(null), 3000);
      } catch (err: any) {
        setPinMsg({ text: err?.message || "Failed to clear PIN", ok: false });
      }
      return;
    }
    pinVerifyOpRef.current += 1;
    setPinVerifying(false);
    setPinSetupStep("prompt_password");
    setPinPromptPw("");
    setPinActivePassword("");
    setPinSetupFirst("");
    setPinSetupConfirm("");
    setPinModalError("");
    setShowPinSetupModal(true);
  };

  const handleVerifyPromptPassword = async () => {
    if (!pinPromptPw) {
      setPinModalError("Master password is required.");
      return;
    }
    if (pinVerifying) return;
    const opId = ++pinVerifyOpRef.current;
    const enteredPassword = pinPromptPw;
    setPinVerifying(true);
    setPinModalError("");
    try {
      const res = await new Promise<{ valid?: boolean; error?: string }>((resolve) => {
        chrome.runtime.sendMessage({ type: "VERIFY_MASTER_PASSWORD", password: enteredPassword }, (resp) => {
          if (chrome.runtime.lastError) {
            resolve({ valid: false, error: chrome.runtime.lastError.message });
            return;
          }
          resolve(resp || { valid: false });
        });
      });
      if (opId !== pinVerifyOpRef.current) return;

      if (!res?.valid) {
        setPinModalError(res?.error || "Incorrect master password.");
        return;
      }

      setPinActivePassword(enteredPassword);
      setPinPromptPw("");
      setPinModalError("");
      setPinSetupStep("choose_pin");
      setPinSetupFirst("");
      setPinSetupConfirm("");
    } finally {
      if (opId === pinVerifyOpRef.current) {
        setPinVerifying(false);
      }
    }
  };

  const handleSaveNewPin = async () => {
    if (!pinSetupConfirm || pinSetupConfirm.length !== pinSetupLength) {
      setPinModalError(`Please enter all ${pinSetupLength} digits.`);
      return;
    }
    if (pinSetupFirst !== pinSetupConfirm) {
      setPinModalError("PINs do not match. Please try again.");
      setPinSetupConfirm("");
      setPinSetupStep("choose_pin");
      return;
    }
    if (!pinActivePassword) {
      setPinModalError("Authorization expired. Please re-authorize.");
      setPinSetupStep("prompt_password");
      return;
    }

    setPinSetupSaving(true);
    setPinModalError("");
    try {
      const result = await setupPin(pinSetupConfirm, pinActivePassword, serverUrl);
      if (!result?.success) {
        setPinModalError(result?.error || "Failed to configure PIN.");
        return;
      }
      setPinEnabled(true);
      setPinLength(pinSetupLength);
      setShowPinSetupModal(false);
      setPinActivePassword("");
      setPinSetupFirst("");
      setPinSetupConfirm("");
      setPinMsg({ text: `Quick PIN configured (${pinSetupLength} digits).`, ok: true });
      setTimeout(() => setPinMsg(null), 3500);
    } catch (err: any) {
      setPinModalError(err?.message || "Failed to configure PIN.");
    } finally {
      setPinSetupSaving(false);
    }
  };

  const handleStartChangePin = () => {
    pinVerifyOpRef.current += 1;
    setPinVerifying(false);
    setPinSetupStep("prompt_password");
    setPinPromptPw("");
    setPinActivePassword("");
    setPinSetupFirst("");
    setPinSetupConfirm("");
    setPinModalError("");
    setShowPinSetupModal(true);
  };

  const handleAutolockChange = (minutes: string) => {
    setAutoLockMinutes(minutes);
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.set({ autolock_minutes: minutes });
      chrome.runtime?.sendMessage({ type: "SET_AUTO_LOCK", minutes });
    }
  };

  const handleWidthChange = (width: PopupWidth) => {
    setPopupWidth(width);
    applyPopupWidth(width);
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.set({ vaultr_popup_width: width });
    }
  };

  const handleSaveUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeServerUrl(url);
    if (!cleaned) {
      setUrlError("Enter a valid https:// or http:// VaultR server URL.");
      return;
    }
    setUrlError("");
    setUrl(cleaned);
    await onUpdateServerUrl(cleaned);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const openExternalReleaseUrl = (rawUrl?: string | null) => {
    const target = rawUrl && isTrustedGithubReleaseUrl(rawUrl) ? rawUrl : VAULTR_GITHUB_RELEASES_URL;
    if (typeof chrome !== "undefined" && chrome.tabs) {
      chrome.tabs.create({ url: target });
    } else {
      window.open(target, "_blank", "noopener,noreferrer");
    }
  };

  const openSite = (path = "") => {
    const cleanServer = sanitizeServerUrl(serverUrl) || "https://vaultr.cvweb.qzz.io";
    const cleanPath = path.startsWith("/") ? path : `/${path}`;
    const targetUrl = path ? `${cleanServer}${cleanPath}` : cleanServer;
    const validatedTarget = sanitizeServerUrl(targetUrl);
    if (!validatedTarget) return;
    if (typeof chrome !== "undefined" && chrome.tabs) {
      chrome.tabs.create({ url: validatedTarget });
    } else {
      window.open(validatedTarget, "_blank", "noopener,noreferrer");
    }
  };

  function loadSessions() {
    if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) return;
    setSessionsLoading(true);
    setSessionsError("");
    chrome.runtime.sendMessage({ type: "GET_SESSIONS" }, (res) => {
      setSessionsLoading(false);
      if (chrome.runtime?.lastError) {
        setSessionsError("Could not connect to background service.");
        return;
      }
      if (res?.error) {
        setSessionsError(res.error);
        return;
      }
      if (Array.isArray(res?.sessions)) {
        setSessions(res.sessions);
      }
    });
  }

  function handleRevokeSession(sessionId: string) {
    if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) return;
    setRevokingId(sessionId);
    chrome.runtime.sendMessage({ type: "REVOKE_SESSION", sessionId }, (res) => {
      setRevokingId(null);
      if (chrome.runtime?.lastError || res?.error) {
        setSessionsError(res?.error || "Failed to revoke session.");
        return;
      }
      setSessions((prev) => prev.filter((s) => s.sessionId !== sessionId));
    });
  }

  function handleRevokeAllSessions() {
    if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) return;
    setRevokingAll(true);
    chrome.runtime.sendMessage({ type: "REVOKE_ALL_SESSIONS" }, (res) => {
      setRevokingAll(false);
      setConfirmRevokeAll(false);
      if (chrome.runtime?.lastError || res?.error) {
        setSessionsError(res?.error || "Failed to revoke sessions.");
        return;
      }
      setSessions((prev) => prev.filter((s) => s.isCurrent));
    });
  }

  useEffect(() => {
    if (!onSubNavChange) return;

    if (!activeFolder) {
      onSubNavChange(null);
    } else {
      const title = SETTINGS_FOLDER_TITLES[activeFolder] || "Settings";
      const backTooltip =
        (activeFolder === "change_password" || activeFolder === "sessions") && prevFolder === "security"
          ? "Back to Account Security"
          : "Back to Settings";

      onSubNavChange({
        folder: activeFolder,
        title,
        onBack: navigateBack,
        backTooltip,
        onRefresh: activeFolder === "sessions" ? loadSessions : undefined,
        isRefreshing: activeFolder === "sessions" ? sessionsLoading : false,
      });
    }
  }, [activeFolder, prevFolder, sessionsLoading, onSubNavChange, navigateBack]);

  useEffect(() => {
    return () => {
      onSubNavChange?.(null);
    };
  }, [onSubNavChange]);

  const handleChangeMasterPassword = () => {
    if (!oldPw || !newPw || !confirmPw) return;
    if (newPw !== confirmPw) {
      setPwMsg({ text: "New passwords do not match.", ok: false });
      return;
    }
    if (newPw.length < 8) {
      setPwMsg({ text: "Password must be at least 8 characters.", ok: false });
      return;
    }
    if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) {
      setPwMsg({ text: "Could not reach background service.", ok: false });
      return;
    }
    setPwChanging(true);
    setPwMsg(null);
    chrome.runtime.sendMessage(
      { type: "CHANGE_MASTER_PASSWORD", oldPassword: oldPw, newPassword: newPw },
      (res) => {
        setPwChanging(false);
        if (chrome.runtime?.lastError) {
          setPwMsg({ text: "Could not reach background service.", ok: false });
          return;
        }
        if (res?.success) {
          setPwMsg({ text: "Master password changed & vault re-encrypted successfully!", ok: true });
          setOldPw("");
          setNewPw("");
          setConfirmPw("");
        } else {
          setPwMsg({ text: res?.error || "Failed to change master password.", ok: false });
        }
      }
    );
  };

  const renderSessionCard = (session: SessionData) => {
    const isThisExtension = session.isCurrent;
    const isBusy = revokingId === session.sessionId;
    const isMob = session.isMobile || session.clientType === "mobile_app" || session.clientType === "mobile_browser";

    return (
      <div
        key={session.sessionId}
        style={{
          padding: "10px 12px",
          borderRadius: 10,
          border: isThisExtension ? "1px solid rgba(56, 189, 248, 0.4)" : "1px solid var(--border)",
          background: isThisExtension ? "rgba(56, 189, 248, 0.05)" : "var(--surface)",
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 10,
          marginTop: 6,
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", gap: 10, flex: 1, minWidth: 0 }}>
          <div
            style={{
              width: 30,
              height: 30,
              borderRadius: 8,
              background: isThisExtension ? "rgba(56, 189, 248, 0.15)" : "var(--surface-2)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: isThisExtension ? "#38bdf8" : "var(--neutral-400)",
              flexShrink: 0,
              marginTop: 1,
            }}
          >
            {isMob ? <Smartphone size={15} /> : <Monitor size={15} />}
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "var(--neutral-100)" }}>
                {session.deviceName || session.browser || "Unknown Device"}
              </span>
              {isThisExtension && (
                <span
                  style={{
                    fontSize: 9.5,
                    fontWeight: 700,
                    padding: "1px 6px",
                    borderRadius: 4,
                    background: "rgba(56, 189, 248, 0.15)",
                    color: "#38bdf8",
                    border: "1px solid rgba(56, 189, 248, 0.3)",
                  }}
                >
                  THIS EXTENSION
                </span>
              )}
            </div>

            <div style={{ fontSize: 11, color: "var(--neutral-400)", marginTop: 2, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <span>{session.browser}</span>
              {session.os && <span>· {session.os}</span>}
              {session.city && session.country && (
                <span>· {session.city}, {session.country}</span>
              )}
            </div>

            <div style={{ fontSize: 10, color: "var(--neutral-500)", marginTop: 3, display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 3 }}>
                <Clock size={10} /> {relativeTime(session.lastActiveAt)}
              </span>
              <span>Signed in {formatDate(session.createdAt)}</span>
            </div>
          </div>
        </div>

        {!isThisExtension && (
          <button
            type="button"
            className="btn btn-ghost"
            style={{
              height: 26,
              padding: "0 8px",
              fontSize: 10.5,
              color: "#f87171",
              borderColor: "rgba(239, 68, 68, 0.25)",
              flexShrink: 0,
            }}
            disabled={isBusy || revokingAll}
            onClick={() => handleRevokeSession(session.sessionId)}
            title="Sign out this session"
          >
            {isBusy ? (
              <Loader2 size={11} className="animate-spin" />
            ) : (
              <>
                <Trash2 size={11} />
                <span>Revoke</span>
              </>
            )}
          </button>
        )}
      </div>
    );
  };

  const avatarUri = resolveAvatarUrl(accountInfo.image || (accountInfo as any).avatarUrl, serverUrl);
  const currentSession = sessions.find((s) => s.isCurrent);
  const otherSessions = sessions.filter((s) => !s.isCurrent);

  const initials = accountInfo.name
    ? accountInfo.name.slice(0, 2).toUpperCase()
    : accountInfo.email
    ? accountInfo.email.slice(0, 2).toUpperCase()
    : "VA";

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", flex: 1, minHeight: 0, overflow: "hidden", background: "var(--bg)" }}>
      {/* ════════════════════════════════════════════════════════════════════
          VIEW A: ROOT FOLDERS LIST (Simple folder layout like in mobile)
         ════════════════════════════════════════════════════════════════════ */}
      {activeFolder === null ? (
        <div
          key={`root-${animKey}`}
          className="screen-body"
          style={{ padding: "12px 14px 24px", display: "flex", flexDirection: "column", gap: 14, width: "100%", maxWidth: 440, margin: "0 auto" }}
        >
          {/* Account Profile Header - Minimal, No Div Box, Bigger Avatar */}
          <div
            onClick={() => openSite("/settings")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 14,
              padding: "4px 2px",
              cursor: "pointer",
            }}
            title="Manage Account on VaultR"
          >
            {avatarUri ? (
              <img
                src={avatarUri}
                alt=""
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: "50%",
                  objectFit: "cover",
                  flexShrink: 0,
                  border: "1px solid var(--border)",
                }}
              />
            ) : (
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: "50%",
                  background: "var(--surface-2)",
                  border: "1px solid var(--border)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 16,
                  fontWeight: 700,
                  color: "var(--neutral-200)",
                  flexShrink: 0,
                  letterSpacing: "-0.5px",
                }}
              >
                {initials}
              </div>
            )}
            <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", justifyContent: "center" }}>
              <div style={{ fontSize: 14.5, fontWeight: 600, color: "var(--neutral-100)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {accountInfo.name || accountInfo.email || "Vaultr User"}
              </div>
              {accountInfo.email && (
                <div style={{ fontSize: 12, color: "var(--neutral-500)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginTop: 2 }}>
                  {accountInfo.email}
                </div>
              )}
            </div>
            <ExternalLink size={15} style={{ color: "var(--neutral-500)", flexShrink: 0 }} />
          </div>

          {/* Settings Folders Group (Simple folder layout like in mobile) */}
          <div>
            <div className="section-label" style={{ marginBottom: 4, padding: "0 2px" }}>SETTINGS</div>
            <div className="mobile-settings-group">
              {/* Folder 1: Autofill */}
              <div
                className="mobile-settings-row"
                onClick={() => navigateToFolder("autofill")}
              >
                <div className="mobile-settings-icon-wrap" style={{ background: "rgba(56, 189, 248, 0.12)", color: "#38bdf8" }}>
                  <KeyRound size={17} />
                </div>
                <div className="mobile-settings-text">
                  <div className="mobile-settings-title">Autofill & Integration</div>
                  <div className="mobile-settings-sub">Default manager, auto-submit, 2FA copy & shortcuts</div>
                </div>
                <ChevronRight size={15} style={{ color: "var(--neutral-500)", flexShrink: 0 }} />
              </div>

              <div className="mobile-settings-divider" />

              {/* Folder 2: Account Security */}
              <div
                className="mobile-settings-row"
                onClick={() => navigateToFolder("security")}
              >
                <div className="mobile-settings-icon-wrap" style={{ background: "rgba(16, 185, 129, 0.12)", color: "#10b981" }}>
                  <ShieldCheck size={17} />
                </div>
                <div className="mobile-settings-text">
                  <div className="mobile-settings-title">Account Security</div>
                  <div className="mobile-settings-sub">Biometrics, quick PIN, auto-lock timeout & passkeys</div>
                </div>
                <ChevronRight size={15} style={{ color: "var(--neutral-500)", flexShrink: 0 }} />
              </div>

              <div className="mobile-settings-divider" />

              {/* Folder 3: Change Master Password */}
              <div
                className="mobile-settings-row"
                onClick={() => navigateToFolder("change_password")}
              >
                <div className="mobile-settings-icon-wrap" style={{ background: "rgba(251, 191, 36, 0.12)", color: "#fbbf24" }}>
                  <KeyRound size={17} />
                </div>
                <div className="mobile-settings-text">
                  <div className="mobile-settings-title">Change Master Password</div>
                  <div className="mobile-settings-sub">Update encryption key & master password</div>
                </div>
                <ChevronRight size={15} style={{ color: "var(--neutral-500)", flexShrink: 0 }} />
              </div>

              <div className="mobile-settings-divider" />

              {/* Folder 4: Active Sessions */}
              <div
                className="mobile-settings-row"
                onClick={() => navigateToFolder("sessions")}
              >
                <div className="mobile-settings-icon-wrap" style={{ background: "rgba(56, 189, 248, 0.12)", color: "#38bdf8" }}>
                  <Monitor size={17} />
                </div>
                <div className="mobile-settings-text">
                  <div className="mobile-settings-title">Active Sessions</div>
                  <div className="mobile-settings-sub">
                    {sessions.length > 0
                      ? `${sessions.length} active session${sessions.length !== 1 ? "s" : ""} on devices`
                      : "Review and revoke active sign-ins"}
                  </div>
                </div>
                <ChevronRight size={15} style={{ color: "var(--neutral-500)", flexShrink: 0 }} />
              </div>

              <div className="mobile-settings-divider" />

              {/* Folder 5: Themes & Appearance */}
              <div
                className="mobile-settings-row"
                onClick={() => navigateToFolder("themes")}
              >
                <div className="mobile-settings-icon-wrap" style={{ background: "rgba(168, 85, 247, 0.12)", color: "#a855f7" }}>
                  <Palette size={17} />
                </div>
                <div className="mobile-settings-text">
                  <div className="mobile-settings-title">Themes & Appearance</div>
                  <div className="mobile-settings-sub">Dark, Zinc Light, Midnight, window size & animations</div>
                </div>
                <ChevronRight size={15} style={{ color: "var(--neutral-500)", flexShrink: 0 }} />
              </div>

              <div className="mobile-settings-divider" />

              {/* Folder 6: About VaultR */}
              <div
                className="mobile-settings-row"
                onClick={() => navigateToFolder("about")}
              >
                <div className="mobile-settings-icon-wrap" style={{ background: "rgba(245, 158, 11, 0.12)", color: "#f59e0b" }}>
                  <Info size={17} />
                </div>
                <div className="mobile-settings-text">
                  <div className="mobile-settings-title" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span>About VaultR & Resources</span>
                    {hasExtUpdate && latestRelease && (
                      <span
                        style={{
                          fontSize: 9.5,
                          fontWeight: 700,
                          padding: "1px 6px",
                          borderRadius: 5,
                          background: "rgba(245, 158, 11, 0.14)",
                          color: "#fbbf24",
                          border: "1px solid rgba(245, 158, 11, 0.3)",
                          fontFamily: "monospace",
                        }}
                      >
                        {latestRelease.tagName}
                      </span>
                    )}
                  </div>
                  <div className="mobile-settings-sub">
                    {hasExtUpdate && latestRelease
                      ? `Update ${latestRelease.tagName} available • Download & release notes`
                      : "Version specs, updates, server connection & guides"}
                  </div>
                </div>
                <ChevronRight size={15} style={{ color: "var(--neutral-500)", flexShrink: 0 }} />
              </div>
            </div>
          </div>

          {/* Quick Lock Vault Button */}
          <button
            className="btn btn-danger"
            style={{ width: "100%", height: 36, justifyContent: "center", borderRadius: 10, fontSize: 12, fontWeight: 500 }}
            onClick={onLock}
          >
            <Lock size={13} style={{ marginRight: 4 }} />
            Lock Vault Now
          </button>

          {/* Minimal Card-Free Version Footer */}
          <div style={{ padding: "16px 0 8px", textAlign: "center", userSelect: "none" }}>
            <span
              style={{
                fontSize: 11,
                fontWeight: 500,
                color: "var(--neutral-500)",
                letterSpacing: "0.03em",
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
              }}
            >
              v{VAULTR_VERSION}
            </span>
          </div>
        </div>
      ) : (
        /* ════════════════════════════════════════════════════════════════════
            VIEW B: INDIVIDUAL FOLDER SETTINGS SCREEN (Full width, no side-rail)
           ════════════════════════════════════════════════════════════════════ */
        <div style={{ display: "flex", flexDirection: "column", height: "100%", flex: 1, minHeight: 0, overflow: "hidden" }}>
          {/* Full-width scrollable folder contents */}
          <div
            key={`folder-${activeFolder}-${animKey}`}
            className="screen-body"
            style={{ flex: 1, minHeight: 0, overflowY: "auto", overflowX: "hidden", padding: "12px 14px 84px", display: "flex", flexDirection: "column", gap: 14 }}
          >
            {/* ─── FOLDER: AUTOFILL ─── */}
            {activeFolder === "autofill" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 20, width: "100%", maxWidth: 440, margin: "0 auto", padding: "4px 2px" }}>
                {/* 1. Default Password Manager */}
                {browserOverrideSupported && (
                  <div>
                    <div className="section-label" style={{ marginBottom: 4, padding: "0 2px" }}>
                      DEFAULT PASSWORD MANAGER
                    </div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 2px" }}>
                      <div style={{ flex: 1, paddingRight: 12 }}>
                        <div style={{ fontSize: 13, fontWeight: 500, color: "var(--neutral-100)", display: "flex", alignItems: "center", gap: 6 }}>
                          Default Password Manager
                          {browserOverrideActive && (
                            <span style={{ fontSize: 9.5, fontWeight: 700, padding: "1px 6px", borderRadius: 4, background: "rgba(16, 185, 129, 0.15)", color: "#10b981", border: "1px solid rgba(16, 185, 129, 0.3)", display: "inline-flex", alignItems: "center", gap: 3 }}>
                              <Check size={9} /> ACTIVE
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 11, color: "var(--neutral-500)", marginTop: 2, lineHeight: 1.4 }}>
                          {isEdgeBrowser
                            ? browserOverrideActive
                              ? "VaultR manages form autofill while Microsoft Wallet remains active for Windows Hello passkeys."
                              : "Suppress browser autofill prompts and let VaultR seamlessly handle logins."
                            : browserOverrideActive
                            ? "VaultR manages browser password saving. Native browser prompts are suppressed."
                            : "Turn off native browser prompts and let VaultR seamlessly autofill and manage logins."}
                        </div>
                      </div>
                      <label className="toggle" style={{ flexShrink: 0 }}>
                        <input
                          type="checkbox"
                          checked={browserOverrideActive}
                          onChange={(e) => handleToggleBrowserOverride(e.target.checked)}
                        />
                        <span className="toggle-slider" />
                      </label>
                    </div>

                    {isEdgeBrowser && browserOverrideActive && (
                      <div style={{ marginTop: 8, padding: "8px 10px", background: "var(--surface)", borderRadius: 8, border: "1px solid var(--border)" }}>
                        <p style={{ fontSize: 10.5, color: "var(--neutral-400)", lineHeight: 1.4, margin: "0 0 6px" }}>
                          To silence Edge&apos;s &quot;Save password?&quot; banner, disable &quot;Offer to save passwords&quot; in Edge:
                        </p>
                        <div className="settings-chip-box">
                          <code className="settings-chip-code">edge://settings/autofill/passwords/settings</code>
                          <button
                            type="button"
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                              padding: "3px 8px",
                              fontSize: 10,
                              fontWeight: 500,
                              borderRadius: 5,
                              background: copiedKey === "edge_autofill" ? "rgba(16, 185, 129, 0.15)" : "var(--surface-2)",
                              color: copiedKey === "edge_autofill" ? "#10b981" : "var(--neutral-200)",
                              border: "1px solid var(--border)",
                              cursor: "pointer",
                              flexShrink: 0,
                            }}
                            onClick={() => {
                              navigator.clipboard.writeText("edge://settings/autofill/passwords/settings");
                              setCopiedKey("edge_autofill");
                              setTimeout(() => setCopiedKey(null), 2000);
                            }}
                          >
                            {copiedKey === "edge_autofill" ? <Check size={11} style={{ color: "#10b981" }} /> : <Copy size={11} />}
                            {copiedKey === "edge_autofill" ? "Copied" : "Copy"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 2. Autofill Behavior */}
                <div>
                  <div className="section-label" style={{ marginBottom: 4, padding: "0 2px" }}>
                    AUTOFILL BEHAVIOR
                  </div>
                  <div style={{ display: "flex", flexDirection: "column" }}>
                    {/* Suggest credentials */}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 2px", borderBottom: "1px solid var(--border)" }}>
                      <div style={{ flex: 1, paddingRight: 12 }}>
                        <div style={{ fontSize: 13, fontWeight: 500, color: "var(--neutral-100)" }}>Suggest credentials</div>
                        <div style={{ fontSize: 11, color: "var(--neutral-500)", marginTop: 2, lineHeight: 1.4 }}>Show VaultR dropdown popup on input fields</div>
                      </div>
                      <label className="toggle" style={{ flexShrink: 0 }}>
                        <input
                          type="checkbox"
                          checked={autofillEnabled}
                          onChange={(e) => handleToggleAutofill(e.target.checked)}
                        />
                        <span className="toggle-slider" />
                      </label>
                    </div>

                    {/* Auto-submit form */}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 2px", borderBottom: "1px solid var(--border)" }}>
                      <div style={{ flex: 1, paddingRight: 12 }}>
                        <div style={{ fontSize: 13, fontWeight: 500, color: "var(--neutral-100)" }}>Auto-submit form</div>
                        <div style={{ fontSize: 11, color: "var(--neutral-500)", marginTop: 2, lineHeight: 1.4 }}>Automatically submit the login form after filling credentials</div>
                      </div>
                      <label className="toggle" style={{ flexShrink: 0 }}>
                        <input
                          type="checkbox"
                          checked={autofillSubmit}
                          onChange={(e) => handleToggleSubmit(e.target.checked)}
                        />
                        <span className="toggle-slider" />
                      </label>
                    </div>

                    {/* Auto-copy 2FA code on fill */}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 2px" }}>
                      <div style={{ flex: 1, paddingRight: 12 }}>
                        <div style={{ fontSize: 13, fontWeight: 500, color: "var(--neutral-100)" }}>Auto-copy 2FA code</div>
                        <div style={{ fontSize: 11, color: "var(--neutral-500)", marginTop: 2, lineHeight: 1.4 }}>Copies one-time TOTP verification code to clipboard upon fill</div>
                      </div>
                      <label className="toggle" style={{ flexShrink: 0 }}>
                        <input
                          type="checkbox"
                          checked={autoCopy2fa}
                          onChange={(e) => handleToggleAutoCopy2fa(e.target.checked)}
                        />
                        <span className="toggle-slider" />
                      </label>
                    </div>
                  </div>
                </div>

                {/* 3. Credentials Capture & Domain Matching */}
                <div>
                  <div className="section-label" style={{ marginBottom: 4, padding: "0 2px" }}>
                    CAPTURE & MATCHING
                  </div>
                  <div style={{ display: "flex", flexDirection: "column" }}>
                    {/* Match base domain */}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 2px", borderBottom: "1px solid var(--border)" }}>
                      <div style={{ flex: 1, paddingRight: 12 }}>
                        <div style={{ fontSize: 13, fontWeight: 500, color: "var(--neutral-100)" }}>Match base domain</div>
                        <div style={{ fontSize: 11, color: "var(--neutral-500)", marginTop: 2, lineHeight: 1.4 }}>Suggest credentials across all subdomains (e.g. login.example.com)</div>
                      </div>
                      <label className="toggle" style={{ flexShrink: 0 }}>
                        <input
                          type="checkbox"
                          checked={subdomainMatching}
                          onChange={(e) => handleToggleSubdomainMatching(e.target.checked)}
                        />
                        <span className="toggle-slider" />
                      </label>
                    </div>

                    {/* Prompt to save new credentials */}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 2px", borderBottom: "1px solid var(--border)" }}>
                      <div style={{ flex: 1, paddingRight: 12 }}>
                        <div style={{ fontSize: 13, fontWeight: 500, color: "var(--neutral-100)" }}>Prompt to save passwords</div>
                        <div style={{ fontSize: 11, color: "var(--neutral-500)", marginTop: 2, lineHeight: 1.4 }}>Ask to save new logins entered into web forms</div>
                      </div>
                      <label className="toggle" style={{ flexShrink: 0 }}>
                        <input
                          type="checkbox"
                          checked={promptSave}
                          onChange={(e) => handleTogglePromptSave(e.target.checked)}
                        />
                        <span className="toggle-slider" />
                      </label>
                    </div>

                    {/* Prompt to update existing credentials */}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 2px" }}>
                      <div style={{ flex: 1, paddingRight: 12 }}>
                        <div style={{ fontSize: 13, fontWeight: 500, color: "var(--neutral-100)" }}>Prompt to update passwords</div>
                        <div style={{ fontSize: 11, color: "var(--neutral-500)", marginTop: 2, lineHeight: 1.4 }}>Offer to update existing entries when password changes are detected</div>
                      </div>
                      <label className="toggle" style={{ flexShrink: 0 }}>
                        <input
                          type="checkbox"
                          checked={promptUpdate}
                          onChange={(e) => handleTogglePromptUpdate(e.target.checked)}
                        />
                        <span className="toggle-slider" />
                      </label>
                    </div>
                  </div>
                </div>

                {/* 4. Browser Integrations */}
                <div>
                  <div className="section-label" style={{ marginBottom: 4, padding: "0 2px" }}>
                    PASSKEYS & HARDWARE
                  </div>
                  <div style={{ display: "flex", flexDirection: "column" }}>
                    {/* Passkeys & WebAuthn */}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 2px" }}>
                      <div style={{ flex: 1, paddingRight: 12 }}>
                        <div style={{ fontSize: 13, fontWeight: 500, color: "var(--neutral-100)" }}>Passkeys & WebAuthn</div>
                        <div style={{ fontSize: 11, color: "var(--neutral-500)", marginTop: 2, lineHeight: 1.4 }}>Save and autofill FIDO2/WebAuthn passkeys directly with VaultR</div>
                      </div>
                      <label className="toggle" style={{ flexShrink: 0 }}>
                        <input
                          type="checkbox"
                          checked={passkeysEnabled}
                          onChange={(e) => handleTogglePasskeys(e.target.checked)}
                        />
                        <span className="toggle-slider" />
                      </label>
                    </div>
                  </div>
                </div>

                {/* 5. Keyboard Shortcuts */}
                <div>
                  <div className="section-label" style={{ marginBottom: 4, padding: "0 2px" }}>
                    KEYBOARD SHORTCUTS
                  </div>
                  <div style={{ display: "flex", flexDirection: "column" }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 2px", borderBottom: "1px solid var(--border)" }}>
                      <span style={{ fontSize: 13, fontWeight: 500, color: "var(--neutral-100)" }}>Autofill credentials</span>
                      <kbd className="settings-kbd-key">
                        {typeof navigator !== "undefined" && navigator.platform?.includes("Mac") ? "⌘ Shift L" : "Ctrl Shift L"}
                      </kbd>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 2px" }}>
                      <span style={{ fontSize: 13, fontWeight: 500, color: "var(--neutral-100)" }}>Copy 2FA TOTP code</span>
                      <kbd className="settings-kbd-key">
                        {typeof navigator !== "undefined" && navigator.platform?.includes("Mac") ? "⌘ Shift T" : "Ctrl Shift T"}
                      </kbd>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ─── FOLDER: SECURITY ─── */}
            {activeFolder === "security" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 20, width: "100%", maxWidth: 440, margin: "0 auto", padding: "4px 2px" }}>
                {/* 1. Unlock Methods */}
                <div>
                  <div className="section-label" style={{ marginBottom: 4, padding: "0 2px" }}>
                    UNLOCK METHODS
                  </div>
                  <div style={{ display: "flex", flexDirection: "column" }}>
                    {/* Biometric */}
                    {biometricsSupported && (
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 2px", borderBottom: "1px solid var(--border)" }}>
                        <div style={{ flex: 1, paddingRight: 12 }}>
                          <div style={{ fontSize: 13, fontWeight: 500, color: "var(--neutral-100)" }}>
                            Biometric Unlock
                          </div>
                          <div style={{ fontSize: 11, color: "var(--neutral-500)", marginTop: 2, lineHeight: 1.4 }}>
                            {biometricsEnrolled
                              ? "Windows Hello or Touch ID unlock is active on this browser."
                              : "Use Windows Hello, Touch ID or system biometric key to unlock without typing your master password."}
                          </div>
                          {bioEnrolling && (
                            <div style={{ fontSize: 11, color: "var(--neutral-400)", marginTop: 6, display: "flex", alignItems: "center", gap: 6 }}>
                              <span className="spinner" style={{ width: 12, height: 12 }} />
                              Authenticating with hardware device…
                            </div>
                          )}
                          {bioError && (
                            <div style={{ fontSize: 11, color: "#f87171", marginTop: 6 }}>{bioError}</div>
                          )}
                        </div>
                        <label className="toggle" style={{ flexShrink: 0 }}>
                          <input
                            type="checkbox"
                            checked={biometricsEnrolled}
                            disabled={bioEnrolling}
                            onChange={(e) => handleToggleBiometrics(e.target.checked)}
                          />
                          <span className="toggle-slider" />
                        </label>
                      </div>
                    )}

                    {/* PIN */}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 2px" }}>
                      <div style={{ flex: 1, paddingRight: 12 }}>
                        <div style={{ fontSize: 13, fontWeight: 500, color: "var(--neutral-100)", display: "flex", alignItems: "center", gap: 6 }}>
                          Quick PIN Unlock
                          {pinEnabled && (
                            <span
                              style={{
                                fontSize: 9.5,
                                fontWeight: 700,
                                padding: "1px 6px",
                                borderRadius: 4,
                                background: "rgba(56, 189, 248, 0.15)",
                                color: "#38bdf8",
                                border: "1px solid rgba(56, 189, 248, 0.3)",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 3,
                              }}
                            >
                              <Check size={9} /> {pinLength}-DIGIT ACTIVE
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 11, color: "var(--neutral-500)", marginTop: 2, lineHeight: 1.4 }}>
                          {pinEnabled
                            ? `Your ${pinLength}-digit PIN is active for fast re-unlock on this device.`
                            : "Set a 4 or 6-digit PIN for fast local re-unlock."}
                        </div>
                        {pinEnabled && (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{
                              height: 24,
                              padding: "0 6px",
                              fontSize: 11,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                              borderRadius: 6,
                              color: "#38bdf8",
                              marginTop: 6,
                            }}
                            onClick={handleStartChangePin}
                          >
                            Change PIN <ChevronRight size={12} />
                          </button>
                        )}
                        {pinMsg && (
                          <div
                            style={{
                              marginTop: 6,
                              fontSize: 11,
                              fontWeight: 500,
                              padding: "4px 8px",
                              borderRadius: 6,
                              background: pinMsg.ok ? "rgba(16, 185, 129, 0.1)" : "rgba(239, 68, 68, 0.1)",
                              border: `1px solid ${pinMsg.ok ? "rgba(16, 185, 129, 0.25)" : "rgba(239, 68, 68, 0.25)"}`,
                              color: pinMsg.ok ? "#10b981" : "#f87171",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                            }}
                          >
                            {pinMsg.ok ? <Check size={12} /> : <Info size={12} />}
                            <span>{pinMsg.text}</span>
                          </div>
                        )}
                      </div>
                      <label className="toggle" style={{ flexShrink: 0 }}>
                        <input
                          type="checkbox"
                          checked={pinEnabled}
                          onChange={(e) => handleTogglePin(e.target.checked)}
                        />
                        <span className="toggle-slider" />
                      </label>
                    </div>
                  </div>
                </div>

                {/* 2. Vault Auto-Lock Timeout */}
                <div>
                  <div className="section-label" style={{ marginBottom: 4, padding: "0 2px" }}>
                    VAULT TIMEOUT
                  </div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 2px" }}>
                    <div style={{ flex: 1, paddingRight: 12 }}>
                      <div style={{ fontSize: 13, fontWeight: 500, color: "var(--neutral-100)" }}>Auto-lock timeout</div>
                      <div style={{ fontSize: 11, color: "var(--neutral-500)", marginTop: 2, lineHeight: 1.4 }}>
                        Lock vault automatically after inactivity
                      </div>
                    </div>
                    <select
                      className="form-select"
                      style={{ width: "auto", fontSize: 11.5, padding: "5px 10px", borderRadius: 8 }}
                      value={autoLockMinutes}
                      onChange={(e) => handleAutolockChange(e.target.value)}
                    >
                      <option value="5">5 minutes</option>
                      <option value="15">15 minutes</option>
                      <option value="30">30 minutes</option>
                      <option value="60">1 hour</option>
                      <option value="browser_close">On browser close</option>
                      <option value="device_logout">On device logout</option>
                      <option value="0">Never</option>
                    </select>
                  </div>
                </div>

                {/* 3. Credentials & Sessions Navigation */}
                <div>
                  <div className="section-label" style={{ marginBottom: 4, padding: "0 2px" }}>
                    SECURITY MANAGEMENT
                  </div>
                  <div style={{ display: "flex", flexDirection: "column" }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "12px 2px",
                        borderBottom: "1px solid var(--border)",
                        cursor: "pointer",
                      }}
                      onClick={() => navigateToFolder("change_password")}
                    >
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 500, color: "var(--neutral-100)" }}>Change Master Password</div>
                        <div style={{ fontSize: 11, color: "var(--neutral-500)", marginTop: 2 }}>Update encryption key & master password</div>
                      </div>
                      <ChevronRight size={15} style={{ color: "var(--neutral-500)" }} />
                    </div>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "12px 2px",
                        cursor: "pointer",
                      }}
                      onClick={() => navigateToFolder("sessions")}
                    >
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 500, color: "var(--neutral-100)" }}>Active Sessions</div>
                        <div style={{ fontSize: 11, color: "var(--neutral-500)", marginTop: 2 }}>
                          {sessions.length > 0 ? `${sessions.length} active sessions on devices` : "Review and revoke active sign-ins"}
                        </div>
                      </div>
                      <ChevronRight size={15} style={{ color: "var(--neutral-500)" }} />
                    </div>
                  </div>
                </div>

                {/* Lock Vault Button */}
                <button
                  className="btn btn-danger"
                  style={{ width: "100%", height: 36, justifyContent: "center", borderRadius: 10, fontSize: 12, fontWeight: 500, marginTop: 4 }}
                  onClick={onLock}
                >
                  <Lock size={13} style={{ marginRight: 4 }} />
                  Lock Vault Now
                </button>
              </div>
            )}

            {/* ─── FOLDER: THEMES & APPEARANCE ─── */}
            {activeFolder === "themes" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 20, width: "100%", maxWidth: 440, margin: "0 auto", padding: "4px 2px" }}>
                {/* 1. Theme */}
                <div>
                  <div className="section-label" style={{ marginBottom: 8, padding: "0 2px" }}>
                    THEME
                  </div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(3, 1fr)",
                      background: "var(--surface)",
                      border: "1px solid var(--border)",
                      borderRadius: 10,
                      padding: 3,
                      gap: 3,
                    }}
                  >
                    {[
                      { id: "dark" as const, label: "Dark", icon: Moon },
                      { id: "light" as const, label: "Light", icon: Sun },
                      { id: "midnight" as const, label: "Midnight", icon: Sparkles },
                    ].map(({ id, label, icon: Icon }) => {
                      const active = activeTheme === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => handleThemeSelect(id)}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: 6,
                            height: 36,
                            borderRadius: 8,
                            border: "none",
                            background: active ? "var(--neutral-800)" : "transparent",
                            color: active ? "var(--neutral-100)" : "var(--neutral-400)",
                            fontSize: 12,
                            fontWeight: active ? 600 : 500,
                            cursor: "pointer",
                            transition: "all 0.15s ease",
                            boxShadow: active ? "0 1px 3px rgba(0, 0, 0, 0.2)" : "none",
                          }}
                        >
                          <Icon size={13} style={{ color: active ? "var(--neutral-100)" : "var(--neutral-500)" }} />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Window Width */}
                <div>
                  <div className="section-label" style={{ marginBottom: 8, padding: "0 2px" }}>
                    WINDOW WIDTH
                  </div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(4, 1fr)",
                      background: "var(--surface)",
                      border: "1px solid var(--border)",
                      borderRadius: 10,
                      padding: 3,
                      gap: 3,
                    }}
                  >
                    {[
                      { id: "normal" as const, label: "380px", hint: "Compact" },
                      { id: "wide" as const, label: "460px", hint: "Wide" },
                      { id: "wider" as const, label: "540px", hint: "Wider" },
                      { id: "extended" as const, label: "620px", hint: "Max" },
                    ].map(({ id, label, hint }) => {
                      const active = popupWidth === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => handleWidthChange(id)}
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            justifyContent: "center",
                            height: 42,
                            borderRadius: 8,
                            border: "none",
                            background: active ? "var(--neutral-800)" : "transparent",
                            color: active ? "var(--neutral-100)" : "var(--neutral-400)",
                            cursor: "pointer",
                            transition: "all 0.15s ease",
                            boxShadow: active ? "0 1px 3px rgba(0, 0, 0, 0.2)" : "none",
                            gap: 1,
                          }}
                        >
                          <span style={{ fontSize: 11.5, fontWeight: active ? 600 : 500 }}>{label}</span>
                          <span style={{ fontSize: 9.5, color: active ? "var(--neutral-300)" : "var(--neutral-500)" }}>{hint}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Preferences */}
                <div>
                  <div className="section-label" style={{ marginBottom: 4, padding: "0 2px" }}>
                    PREFERENCES
                  </div>
                  <div style={{ display: "flex", flexDirection: "column" }}>
                    {/* Badge Count Toggle */}
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "12px 2px",
                        borderBottom: "1px solid var(--border)",
                      }}
                    >
                      <div style={{ flex: 1, paddingRight: 12 }}>
                        <div style={{ fontSize: 13, fontWeight: 500, color: "var(--neutral-100)" }}>
                          Suggestion Badge
                        </div>
                        <div style={{ fontSize: 11, color: "var(--neutral-500)", marginTop: 2, lineHeight: 1.4 }}>
                          Show matching credential count on extension toolbar icon
                        </div>
                      </div>
                      <label className="toggle" style={{ flexShrink: 0 }}>
                        <input
                          type="checkbox"
                          checked={showBadgeCount}
                          onChange={(e) => handleToggleShowBadgeCount(e.target.checked)}
                        />
                        <span className="toggle-slider" />
                      </label>
                    </div>

                    {/* Smooth Animations Toggle */}
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "12px 2px",
                      }}
                    >
                      <div style={{ flex: 1, paddingRight: 12 }}>
                        <div style={{ fontSize: 13, fontWeight: 500, color: "var(--neutral-100)" }}>
                          Interface Animations
                        </div>
                        <div style={{ fontSize: 11, color: "var(--neutral-500)", marginTop: 2, lineHeight: 1.4 }}>
                          Smooth screen transitions and cipher scramble effects
                        </div>
                      </div>
                      <label className="toggle" style={{ flexShrink: 0 }}>
                        <input
                          type="checkbox"
                          checked={showAnimations}
                          onChange={(e) => handleToggleShowAnimations(e.target.checked)}
                        />
                        <span className="toggle-slider" />
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ─── FOLDER: ABOUT ─── */}
            {activeFolder === "about" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 20, width: "100%", maxWidth: 440, margin: "0 auto", padding: "4px 2px" }}>
                {/* 1. VaultR Hero Brand */}
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", padding: "16px 0 10px", gap: 8 }}>
                  <img
                    src={activeTheme === "light" ? "brand/vaultr-full-light-transparent.png" : "brand/vaultr-full-dark-transparent.png"}
                    alt="VaultR"
                    style={{ height: 26, width: "auto", objectFit: "contain" }}
                  />
                  <div style={{ fontSize: 11, color: "var(--neutral-400)", maxWidth: 280, lineHeight: 1.4 }}>
                    Zero-Knowledge Password Management & Digital Security
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", justifyContent: "center", marginTop: 4 }}>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 600,
                        padding: "2px 8px",
                        borderRadius: 6,
                        background: "var(--surface)",
                        color: "var(--neutral-300)",
                        border: "1px solid var(--border)",
                        fontFamily: "monospace",
                      }}
                    >
                      v{VAULTR_VERSION}
                    </span>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 600,
                        padding: "2px 8px",
                        borderRadius: 6,
                        background: "rgba(16, 185, 129, 0.1)",
                        color: "#10b981",
                        border: "1px solid rgba(16, 185, 129, 0.25)",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 3,
                      }}
                    >
                      <Check size={10} /> Zero-Knowledge
                    </span>
                  </div>
                  <div style={{ fontSize: 9.5, color: "var(--neutral-500)", fontFamily: "monospace" }}>
                    Build {VAULTR_BUILD_NUMBER} · {VAULTR_CRYPTO_SPEC.algorithm}
                  </div>
                </div>

                {/* 2. Software Updates (GitHub Releases) */}
                <div>
                  <div className="section-label" style={{ marginBottom: 6, padding: "0 2px" }}>
                    SOFTWARE UPDATES
                  </div>
                  <div
                    style={{
                      padding: 12,
                      borderRadius: 12,
                      background: "var(--surface)",
                      border: hasExtUpdate
                        ? "1px solid rgba(245, 158, 11, 0.32)"
                        : "1px solid var(--border)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
                        {hasExtUpdate ? (
                          <Download size={14} style={{ color: "#fbbf24", flexShrink: 0 }} />
                        ) : updateError ? (
                          <AlertCircle size={14} style={{ color: "#fbbf24", flexShrink: 0 }} />
                        ) : (
                          <CheckCircle2 size={14} style={{ color: "#10b981", flexShrink: 0 }} />
                        )}
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--neutral-100)" }}>
                            {updateChecking
                              ? "Checking GitHub Releases..."
                              : hasExtUpdate && latestRelease
                              ? `Update Ready: ${latestRelease.tagName}`
                              : updateError
                              ? "Update Check Unavailable"
                              : `Up to Date (v${VAULTR_VERSION})`}
                          </div>
                          <div style={{ fontSize: 11, color: "var(--neutral-500)", marginTop: 1 }}>
                            {hasExtUpdate && latestRelease
                              ? `Installed v${VAULTR_VERSION} • ${latestRelease.title}`
                              : updateError
                              ? updateError
                              : updateLastChecked
                              ? `Checked ${new Date(updateLastChecked).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                              : "Check GitHub Releases for newer builds"}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {hasExtUpdate && latestRelease?.extensionAsset && (
                        <button
                          className="btn btn-primary"
                          style={{ width: "100%", height: 34, justifyContent: "center", fontSize: 12, borderRadius: 9 }}
                          onClick={() => openExternalReleaseUrl(latestRelease.extensionAsset?.downloadUrl)}
                        >
                          <Download size={13} style={{ marginRight: 6 }} />
                          Download Extension ZIP
                          {latestRelease.extensionAsset.sizeBytes > 0
                            ? ` (${formatReleaseAssetSize(latestRelease.extensionAsset.sizeBytes)})`
                            : ""}
                        </button>
                      )}
                      {hasExtUpdate && latestRelease?.apkAsset && (
                        <button
                          className="btn btn-ghost"
                          style={{ width: "100%", height: 32, justifyContent: "center", fontSize: 11.5, borderRadius: 8 }}
                          onClick={() => openExternalReleaseUrl(latestRelease.apkAsset?.downloadUrl)}
                        >
                          <Smartphone size={12} style={{ marginRight: 5 }} />
                          Download Android APK ({formatReleaseAssetSize(latestRelease.apkAsset.sizeBytes)})
                        </button>
                      )}
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          className="btn btn-ghost"
                          disabled={updateChecking}
                          style={{ flex: 1, height: 32, justifyContent: "center", fontSize: 11.5, borderRadius: 8 }}
                          onClick={() => runExtUpdateCheck(true)}
                        >
                          <RefreshCw
                            size={12}
                            style={{ marginRight: 5 }}
                            className={updateChecking ? "animate-spin" : undefined}
                          />
                          {updateChecking ? "Checking..." : "Check for Updates"}
                        </button>
                        <button
                          className="btn btn-ghost"
                          style={{ flex: 1, height: 32, justifyContent: "center", fontSize: 11.5, borderRadius: 8 }}
                          onClick={() => openExternalReleaseUrl(latestRelease?.htmlUrl || VAULTR_GITHUB_RELEASES_URL)}
                        >
                          <ExternalLink size={12} style={{ marginRight: 5 }} />
                          GitHub Releases
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Server Connection */}
                <div>
                  <div className="section-label" style={{ marginBottom: 4, padding: "0 2px" }}>
                    SERVER CONNECTION
                  </div>
                  <form onSubmit={handleSaveUrl} style={{ marginTop: 8 }}>
                    <div style={{ display: "flex", gap: 8 }}>
                      <input
                        type="text"
                        className="form-input"
                        value={url}
                        onChange={(e) => {
                          setUrl(e.target.value);
                          if (urlError) setUrlError("");
                        }}
                        placeholder="https://vaultr.yourdomain.com"
                        style={{ flex: 1, height: 36, fontSize: 12, borderRadius: 10 }}
                      />
                      <button
                        type="submit"
                        className={`btn btn-primary${saved ? " btn-success" : ""}`}
                        style={{ height: 36, padding: "0 14px", fontSize: 12, borderRadius: 10 }}
                      >
                        {saved ? "Saved" : "Save"}
                      </button>
                    </div>
                    {urlError && (
                      <div style={{ fontSize: 11, color: "#f87171", marginTop: 6 }}>{urlError}</div>
                    )}
                  </form>
                  <button
                    className="btn btn-ghost"
                    style={{ width: "100%", height: 32, justifyContent: "center", fontSize: 11.5, borderRadius: 8, marginTop: 8 }}
                    onClick={() => openSite()}
                  >
                    <Globe size={12} style={{ marginRight: 4 }} />
                    Open VaultR Web App
                  </button>
                </div>

                {/* 3. Resources & Support */}
                <div>
                  <div className="section-label" style={{ marginBottom: 4, padding: "0 2px" }}>
                    RESOURCES & SUPPORT
                  </div>
                  <div style={{ display: "flex", flexDirection: "column" }}>
                    {[
                      { label: "Documentation & Guides", icon: BookOpen, path: "/docs" },
                      { label: "Release Notes & Changelog", icon: History, path: "/changelog" },
                      { label: "Security Architecture", icon: Shield, path: "/security" },
                      { label: "Privacy Policy & Terms", icon: FileText, path: "/privacy" },
                      { label: "Help Desk & Support", icon: LifeBuoy, path: "/settings/support" },
                    ].map(({ label, icon: Icon, path }, idx, arr) => (
                      <div
                        key={path}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "12px 2px",
                          borderBottom: idx < arr.length - 1 ? "1px solid var(--border)" : "none",
                          cursor: "pointer",
                        }}
                        onClick={() => openSite(path)}
                      >
                        <span style={{ fontSize: 12.5, fontWeight: 500, color: "var(--neutral-200)" }}>
                          {label}
                        </span>
                        <ExternalLink size={12} style={{ color: "var(--neutral-500)" }} />
                      </div>
                    ))}
                  </div>
                </div>

                {/* End-to-End Encrypted Footer */}
                <div style={{ textAlign: "center", padding: "8px 0 16px", fontSize: 10, color: "var(--neutral-500)", userSelect: "none" }}>
                  VaultR Core · End-to-End Zero-Knowledge Encrypted
                </div>
              </div>
            )}

            {/* ─── FOLDER: CHANGE MASTER PASSWORD ─── */}
            {activeFolder === "change_password" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 14, width: "100%", maxWidth: 380, margin: "0 auto" }}>
                {/* Intro summary */}
                <div style={{ padding: "2px 2px" }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "var(--neutral-100)" }}>
                    Update Master Password
                  </div>
                  <div style={{ fontSize: 11, color: "var(--neutral-400)", lineHeight: 1.45, marginTop: 2 }}>
                    Your master password derives your local zero-knowledge PBKDF2 encryption key. All vault credentials will be automatically re-encrypted with your new key.
                  </div>
                </div>

                {/* Form fields */}
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div>
                    <label style={{ display: "block", fontSize: 11, fontWeight: 600, color: "var(--neutral-300)", marginBottom: 5 }}>
                      Current Master Password
                    </label>
                    <PasswordField
                      value={oldPw}
                      onChange={setOldPw}
                      placeholder="Enter current password"
                      disabled={pwChanging}
                    />
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: 11, fontWeight: 600, color: "var(--neutral-300)", marginBottom: 5 }}>
                      New Master Password
                    </label>
                    <PasswordField
                      value={newPw}
                      onChange={setNewPw}
                      placeholder="Minimum 8 characters"
                      disabled={pwChanging}
                    />
                    {newPw && (
                      <div style={{ marginTop: 6 }}>
                        <div style={{ display: "flex", gap: 4, height: 3 }}>
                          {[1, 2, 3, 4].map((step) => (
                            <div
                              key={step}
                              style={{
                                flex: 1,
                                borderRadius: 2,
                                background: step <= pwStrength.score ? pwStrength.color : "var(--neutral-800)",
                                transition: "background 0.2s ease",
                              }}
                            />
                          ))}
                        </div>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
                          <span style={{ fontSize: 10, color: pwStrength.color, fontWeight: 500 }}>
                            {pwStrength.label}
                          </span>
                          <span style={{ fontSize: 9.5, color: "var(--neutral-500)", fontFamily: "monospace" }}>
                            {newPw.length} chars
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: 11, fontWeight: 600, color: "var(--neutral-300)", marginBottom: 5 }}>
                      Confirm New Master Password
                    </label>
                    <PasswordField
                      value={confirmPw}
                      onChange={setConfirmPw}
                      placeholder="Re-enter new password"
                      disabled={pwChanging}
                    />
                    {confirmPw && newPw !== confirmPw && (
                      <div style={{ fontSize: 10.5, color: "#f87171", marginTop: 4, display: "flex", alignItems: "center", gap: 4 }}>
                        <AlertCircle size={11} /> Passwords do not match
                      </div>
                    )}
                  </div>
                </div>

                {/* Status Message */}
                {pwMsg && (
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 500,
                      padding: "8px 10px",
                      borderRadius: 8,
                      background: pwMsg.ok ? "rgba(16, 185, 129, 0.1)" : "rgba(239, 68, 68, 0.1)",
                      border: `1px solid ${pwMsg.ok ? "rgba(16, 185, 129, 0.25)" : "rgba(239, 68, 68, 0.25)"}`,
                      color: pwMsg.ok ? "#10b981" : "#f87171",
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    {pwMsg.ok ? <Check size={13} style={{ flexShrink: 0 }} /> : <AlertCircle size={13} style={{ flexShrink: 0 }} />}
                    <span>{pwMsg.text}</span>
                  </div>
                )}

                {/* Actions */}
                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 4 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{
                      width: "100%",
                      height: 36,
                      fontSize: 12,
                      fontWeight: 600,
                      justifyContent: "center",
                      borderRadius: 8,
                      gap: 6,
                    }}
                    disabled={pwChanging || !oldPw || !newPw || !confirmPw || newPw !== confirmPw || newPw.length < 8}
                    onClick={handleChangeMasterPassword}
                  >
                    {pwChanging ? (
                      <>
                        <Loader2 size={13} className="animate-spin" />
                        Re-encrypting Vault…
                      </>
                    ) : (
                      <>
                        <KeyRound size={13} />
                        Update Master Password
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{
                      width: "100%",
                      height: 32,
                      fontSize: 11.5,
                      justifyContent: "center",
                      borderRadius: 8,
                    }}
                    disabled={pwChanging}
                    onClick={() => {
                      setOldPw("");
                      setNewPw("");
                      setConfirmPw("");
                      setPwMsg(null);
                      navigateBack();
                    }}
                  >
                    Cancel
                  </button>
                </div>

                {/* Security Footer Notice */}
                <div style={{ fontSize: 10, color: "var(--neutral-500)", textAlign: "center", lineHeight: 1.4, marginTop: 4 }}>
                  VaultR utilizes zero-knowledge cryptography. Your password is never sent to any server in plaintext.
                </div>
              </div>
            )}

            {/* ─── FOLDER: ACTIVE SESSIONS ─── */}
            {activeFolder === "sessions" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 14, width: "100%", maxWidth: 440, margin: "0 auto", padding: "4px 2px" }}>
                {/* Intro summary row */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "2px 2px" }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "var(--neutral-100)" }}>
                      Connected Devices
                    </div>
                    <div style={{ fontSize: 11, color: "var(--neutral-400)", marginTop: 1 }}>
                      {sessionsLoading && sessions.length === 0
                        ? "Fetching active devices…"
                        : `${sessions.length} active session${sessions.length !== 1 ? "s" : ""} on your account`}
                    </div>
                  </div>

                  {otherSessions.length > 0 && !confirmRevokeAll && (
                    <button
                      type="button"
                      onClick={() => setConfirmRevokeAll(true)}
                      disabled={revokingAll}
                      style={{
                        background: "rgba(239, 68, 68, 0.08)",
                        border: "1px solid rgba(239, 68, 68, 0.25)",
                        color: "#f87171",
                        fontSize: 11,
                        fontWeight: 500,
                        cursor: revokingAll ? "not-allowed" : "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        padding: "5px 8px",
                        borderRadius: 6,
                        flexShrink: 0,
                      }}
                    >
                      <Trash2 size={11} />
                      Revoke Others ({otherSessions.length})
                    </button>
                  )}
                </div>

                {/* Confirm Revoke All Box */}
                {confirmRevokeAll && (
                  <div
                    style={{
                      padding: "12px",
                      borderRadius: 10,
                      border: "1px solid rgba(239, 68, 68, 0.3)",
                      background: "rgba(239, 68, 68, 0.08)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                    }}
                  >
                    <p style={{ fontSize: 11.5, color: "var(--danger)", lineHeight: 1.4, margin: 0 }}>
                      Are you sure you want to sign out all <strong>{otherSessions.length}</strong> other active device{otherSessions.length !== 1 ? "s" : ""}? You will remain signed in on this extension.
                    </p>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-danger"
                        style={{ flex: 1, height: 30, fontSize: 11, justifyContent: "center" }}
                        disabled={revokingAll}
                        onClick={handleRevokeAllSessions}
                      >
                        {revokingAll ? (
                          <>
                            <Loader2 size={11} className="animate-spin" style={{ marginRight: 4 }} />
                            Revoking…
                          </>
                        ) : (
                          "Yes, Revoke All"
                        )}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ flex: 1, height: 30, fontSize: 11, justifyContent: "center" }}
                        onClick={() => setConfirmRevokeAll(false)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* Error Banner */}
                {sessionsError && (
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 500,
                      padding: "8px 10px",
                      borderRadius: 8,
                      background: "rgba(239, 68, 68, 0.1)",
                      border: `1px solid rgba(239, 68, 68, 0.25)`,
                      color: "#f87171",
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <AlertCircle size={13} style={{ flexShrink: 0 }} />
                    <span>{sessionsError}</span>
                  </div>
                )}

                {/* Loading Skeleton */}
                {sessionsLoading && sessions.length === 0 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <div style={{ height: 64, borderRadius: 10, background: "var(--surface-2)", opacity: 0.6 }} className="animate-pulse" />
                    <div style={{ height: 64, borderRadius: 10, background: "var(--surface-2)", opacity: 0.4 }} className="animate-pulse" />
                  </div>
                )}

                {/* Empty State */}
                {!sessionsLoading && sessions.length === 0 && !sessionsError && (
                  <div style={{ textAlign: "center", padding: "28px 14px", display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                    <Monitor size={30} style={{ color: "var(--neutral-600)" }} />
                    <div style={{ fontSize: 12.5, fontWeight: 500, color: "var(--neutral-300)" }}>No active sessions found</div>
                    <div style={{ fontSize: 11, color: "var(--neutral-500)", maxWidth: 240, lineHeight: 1.4 }}>
                      Active sign-ins from your web browsers and mobile apps will appear here.
                    </div>
                  </div>
                )}

                {/* Sessions List */}
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {currentSession && renderSessionCard(currentSession)}
                  {otherSessions.map((s) => renderSessionCard(s))}
                </div>

                {/* Footer Notice */}
                {sessions.length > 0 && (
                  <div style={{ fontSize: 10.5, color: "var(--neutral-500)", lineHeight: 1.4, marginTop: 4, padding: "0 2px" }}>
                    Sessions idle for more than {VAULTR_SESSION_DURATION_DAYS} days are automatically removed. If you notice an unrecognized location or device, revoke it immediately and change your master password.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════
          OVERLAY MODALS (Outside scrollable content)
         ════════════════════════════════════════════════════════════════════ */}

      {/* Password Prompt Modal for Biometrics Setup */}
      {showPasswordPrompt && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.8)",
            backdropFilter: "blur(6px)",
            zIndex: 100,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            style={{
              background: "var(--surface)",
              border: "1px solid var(--border)",
              borderRadius: 16,
              padding: 18,
              width: "100%",
              maxWidth: 280,
              display: "flex",
              flexDirection: "column",
              gap: 12,
              boxShadow: "0 12px 36px rgba(0,0,0,0.6)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Fingerprint size={18} style={{ color: "#34d399" }} />
              <div style={{ fontSize: 13, fontWeight: 600, color: "var(--neutral-100)" }}>
                Enable Biometric Unlock
              </div>
            </div>
            <p style={{ fontSize: 11, color: "var(--neutral-400)", lineHeight: 1.4, margin: 0 }}>
              Enter your master password once to authorize Windows Hello / Touch ID unlock.
            </p>
            <input
              type="password"
              className="form-input"
              value={promptPassword}
              onChange={(e) => {
                setPromptPassword(e.target.value);
                if (bioError) setBioError("");
              }}
              placeholder="Master password"
              autoFocus
              style={{ width: "100%", height: 38, fontSize: 12 }}
            />
            {bioError && (
              <div style={{ fontSize: 11, color: "#f87171" }}>{bioError}</div>
            )}
            <div style={{ display: "flex", gap: 8 }}>
              <button
                className="btn btn-ghost"
                style={{ flex: 1, height: 34, fontSize: 11, justifyContent: "center" }}
                onClick={() => {
                  bioVerifyOpRef.current += 1;
                  setBioEnrolling(false);
                  setShowPasswordPrompt(false);
                  setPromptPassword("");
                  setBioError("");
                }}
              >
                Cancel
              </button>
              <button
                className="btn btn-primary"
                style={{ flex: 1, height: 34, fontSize: 11, justifyContent: "center" }}
                disabled={!promptPassword || bioEnrolling}
                onClick={() => executeBiometricEnrollment(promptPassword)}
              >
                {bioEnrolling ? "Verifying…" : "Authorize"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick PIN Setup / Change Modal */}
      {showPinSetupModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.82)",
            backdropFilter: "blur(8px)",
            zIndex: 100,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            style={{
              background: "var(--surface)",
              border: "1px solid var(--border)",
              borderRadius: 18,
              padding: "20px 18px 16px",
              width: "100%",
              maxWidth: 310,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 12,
              boxShadow: "0 12px 36px rgba(0,0,0,0.6)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, alignSelf: "flex-start", width: "100%" }}>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  background: "rgba(56, 189, 248, 0.12)",
                  border: "1px solid rgba(56, 189, 248, 0.25)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <Hash size={16} style={{ color: "#38bdf8" }} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--neutral-100)" }}>
                  {pinSetupStep === "prompt_password"
                    ? "Authorize PIN Setup"
                    : pinSetupStep === "confirm_pin"
                    ? "Confirm Your PIN"
                    : pinEnabled
                    ? "Change Quick PIN"
                    : "Set Up Quick PIN"}
                </div>
                <div style={{ fontSize: 11, color: "var(--neutral-500)", marginTop: 1 }}>
                  {pinSetupStep === "prompt_password"
                    ? "Enter master password to proceed"
                    : pinSetupStep === "confirm_pin"
                    ? `Re-enter your ${pinSetupLength}-digit PIN`
                    : `Choose a ${pinSetupLength}-digit PIN`}
                </div>
              </div>
            </div>

            {pinSetupStep === "prompt_password" && (
              <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 10 }}>
                <p style={{ fontSize: 11.5, color: "var(--neutral-400)", lineHeight: 1.4, margin: 0 }}>
                  Enter your master password once to configure PIN re-unlock on this browser.
                </p>
                <input
                  type="password"
                  className="form-input"
                  value={pinPromptPw}
                  onChange={(e) => setPinPromptPw(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleVerifyPromptPassword()}
                  placeholder="Master password"
                  autoFocus
                  style={{ width: "100%", height: 38, fontSize: 12 }}
                />
                {pinModalError && (
                  <div style={{ fontSize: 11, color: "#f87171" }}>{pinModalError}</div>
                )}
                <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ flex: 1, height: 34, fontSize: 11.5, justifyContent: "center" }}
                    onClick={() => {
                      pinVerifyOpRef.current += 1;
                      setPinVerifying(false);
                      setShowPinSetupModal(false);
                      setPinPromptPw("");
                      setPinActivePassword("");
                      setPinModalError("");
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ flex: 1, height: 34, fontSize: 11.5, justifyContent: "center" }}
                    disabled={!pinPromptPw || pinVerifying}
                    onClick={handleVerifyPromptPassword}
                  >
                    {pinVerifying ? "Verifying..." : "Continue"}
                  </button>
                </div>
              </div>
            )}

            {pinSetupStep === "choose_pin" && (
              <div style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                {/* Length selector pills */}
                <div style={{ display: "flex", gap: 6, marginBottom: 2 }}>
                  <button
                    type="button"
                    className={`folder-pill ${pinSetupLength === 4 ? "active" : ""}`}
                    onClick={() => {
                      setPinSetupLength(4);
                      setPinSetupFirst("");
                      setPinModalError("");
                    }}
                    style={{ padding: "4px 10px", fontSize: 11 }}
                  >
                    4 Digits
                  </button>
                  <button
                    type="button"
                    className={`folder-pill ${pinSetupLength === 6 ? "active" : ""}`}
                    onClick={() => {
                      setPinSetupLength(6);
                      setPinSetupFirst("");
                      setPinModalError("");
                    }}
                    style={{ padding: "4px 10px", fontSize: 11 }}
                  >
                    6 Digits
                  </button>
                </div>

                <PinPad
                  length={pinSetupLength}
                  value={pinSetupFirst}
                  onChange={setPinSetupFirst}
                  onComplete={() => {
                    setPinSetupStep("confirm_pin");
                    setPinSetupConfirm("");
                    setPinModalError("");
                  }}
                  errorMessage={pinModalError}
                />

                <div style={{ width: "100%", display: "flex", justifyContent: "center", marginTop: 4 }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ height: 30, fontSize: 11, color: "var(--neutral-500)", padding: "0 14px" }}
                    onClick={() => {
                      pinVerifyOpRef.current += 1;
                      setPinVerifying(false);
                      setShowPinSetupModal(false);
                      setPinPromptPw("");
                      setPinActivePassword("");
                      setPinSetupFirst("");
                      setPinSetupConfirm("");
                      setPinModalError("");
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {pinSetupStep === "confirm_pin" && (
              <div style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                <PinPad
                  length={pinSetupLength}
                  value={pinSetupConfirm}
                  onChange={setPinSetupConfirm}
                  disabled={pinSetupSaving}
                  onComplete={handleSaveNewPin}
                  errorMessage={pinModalError}
                />

                <div style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ height: 30, fontSize: 11, color: "var(--neutral-400)", padding: "0 10px" }}
                    onClick={() => {
                      setPinSetupStep("choose_pin");
                      setPinSetupConfirm("");
                      setPinModalError("");
                    }}
                  >
                    ← Change PIN
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ height: 30, fontSize: 11, color: "var(--neutral-500)", padding: "0 10px" }}
                    onClick={() => {
                      pinVerifyOpRef.current += 1;
                      setPinVerifying(false);
                      setShowPinSetupModal(false);
                      setPinPromptPw("");
                      setPinActivePassword("");
                      setPinSetupFirst("");
                      setPinSetupConfirm("");
                      setPinModalError("");
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
