"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { useVault } from "@/context/VaultContext";
import { deriveKey } from "@/hooks/useCrypto";
import { authClient } from "@/lib/auth/auth-client";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { QrCodeSvg } from "@/components/ui/QrCodeSvg";
import {
  Timer,
  Clipboard,
  AlertTriangle,
  AlertCircle,
  Eye,
  EyeOff,
  Monitor,
  ShieldCheck,
  Trash2,
  Loader2,
  CheckCircle2,
  Globe,
  Clock,
  LogIn,
  RefreshCw,
  Smartphone,
  MapPin,
  Fingerprint,
  KeyRound,
  Hash,
} from "lucide-react";
import { useSession } from "@/lib/auth/auth-client";
import { getVaultAuthSignal } from "@/hooks/useVaultSession";
import {
  VAULTR_SESSION_DURATION_DAYS,
  VAULTR_KDF_ITERATIONS_V2,
  VaultrApiClient,
  generateKdfSalt,
  rotateVaultCredentials,
} from "@vaultr/core";

// ── Shared sub-components ────────────────────────────────────────────────────

function StatusMsg({ text, ok }: { text: string; ok: boolean }) {
  if (!text) return null;
  return (
    <span className={`text-[12px] flex items-center gap-1.5 ${ok ? "text-emerald-400" : "text-red-400"}`}>
      {ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
      {text}
    </span>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col md:flex-row gap-8 py-10 border-b border-[var(--border)] last:border-0">
      <div className="w-full md:w-1/3 shrink-0">
        <h2 className="text-[14px] font-semibold text-neutral-200">{title}</h2>
        {description && <p className="text-[13px] text-neutral-500 mt-1.5 pr-4 leading-relaxed">{description}</p>}
      </div>
      <div className="w-full md:flex-1 space-y-4">
        {children}
      </div>
    </section>
  );
}

function FieldBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-neutral-900/40 border border-neutral-800/60 rounded-xl p-5">
      {children}
    </div>
  );
}

function LockOption({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 rounded-lg text-[13px] font-medium transition-colors border ${
        active
          ? "border-[var(--accent)] text-[var(--accent)] bg-neutral-900"
          : "border-transparent text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800"
      }`}
    >
      {label}
    </button>
  );
}

function PasswordInput({
  value,
  onChange,
  placeholder,
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  id: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative max-w-md">
      <Input
        id={id}
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="pr-10 font-mono text-[13px] bg-neutral-900 border-neutral-800"
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={() => setShow((v) => !v)}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-300 transition-colors"
      >
        {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}

// ── Session types ────────────────────────────────────────────────────────────

interface SessionData {
  sessionId:    string;
  isCurrent:    boolean;
  deviceName:   string;
  browser:      string;
  os:           string;
  isMobile?:    boolean;
  clientType?:  "mobile_app" | "mobile_browser" | "desktop_web";
  ipAddress:    string | null;
  country:      string | null;
  city:         string | null;
  lastActiveAt: string | null;
  createdAt:    string;
  expiresAt:    string;
}

// ── Time helpers ─────────────────────────────────────────────────────────────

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

function formatDate(iso: string): string {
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

// ── Session card ─────────────────────────────────────────────────────────────

function SessionCard({
  s,
  onRevoke,
  revoking,
  platformAuthAvailable,
}: {
  s: SessionData;
  onRevoke: (id: string) => void;
  revoking: string | null;
  platformAuthAvailable?: boolean;
}) {
  const location = [s.city, s.country].filter(Boolean).join(", ");
  const isRevoking = revoking === s.sessionId;

  const isMobileApp = s.clientType === "mobile_app" || s.browser.toLowerCase().includes("vaultr mobile") || s.deviceName.toLowerCase().includes("vaultr mobile");
  const isMobile = s.isMobile || isMobileApp || s.os.toLowerCase().includes("iphone") || s.os.toLowerCase().includes("android") || s.os.toLowerCase().includes("mobile");

  return (
    <div
      className={`relative flex flex-col sm:flex-row sm:items-start gap-4 p-4 rounded-xl border transition-all ${
        s.isCurrent
          ? "border-emerald-800/60 bg-emerald-950/20"
          : "border-neutral-800/60 bg-neutral-900/30 hover:border-neutral-700/80"
      }`}
    >
      {/* Device icon */}
      <div className={`flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center ${
        s.isCurrent ? "bg-emerald-900/40" : isMobileApp ? "bg-violet-950/50" : isMobile ? "bg-amber-950/50" : "bg-neutral-800/60"
      }`}>
        {isMobile
          ? <Smartphone className={`w-5 h-5 ${s.isCurrent ? "text-emerald-400" : isMobileApp ? "text-violet-400" : "text-amber-400"}`} />
          : <Monitor className={`w-5 h-5 ${s.isCurrent ? "text-emerald-400" : "text-neutral-400"}`} />
        }
      </div>

      {/* Session info */}
      <div className="flex-1 min-w-0 space-y-2">
        <div className="flex items-center gap-2 flex-wrap">
          <p className={`text-[13px] font-semibold ${s.isCurrent ? "text-emerald-300" : "text-neutral-200"}`}>
            {s.deviceName}
          </p>
          {s.isCurrent && (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-900/50 text-emerald-400 border border-emerald-800/50">
              <ShieldCheck className="w-2.5 h-2.5" /> THIS DEVICE
            </span>
          )}
          {isMobileApp ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-violet-950/60 text-violet-300 border border-violet-800/60">
              <Smartphone className="w-2.5 h-2.5 text-violet-400" /> MOBILE APP
            </span>
          ) : isMobile ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-950/60 text-amber-300 border border-amber-800/60">
              <Smartphone className="w-2.5 h-2.5 text-amber-400" /> MOBILE BROWSER
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-neutral-900 text-neutral-400 border border-neutral-800">
              <Monitor className="w-2.5 h-2.5 text-neutral-500" /> DESKTOP WEB
            </span>
          )}
          {/* Enrolled Security Credentials & Auth Badges */}
          {s.isCurrent ? (
            <>
              {platformAuthAvailable && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-950/60 text-indigo-300 border border-indigo-800/50">
                  <ShieldCheck className="w-2.5 h-2.5 text-indigo-400" /> WINDOWS HELLO / TOUCH ID
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-950/60 text-sky-300 border border-sky-800/50">
                <KeyRound className="w-2.5 h-2.5 text-sky-400" /> PASSKEY PROVIDER
              </span>
            </>
          ) : isMobileApp ? (
            <>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-950/60 text-emerald-300 border border-emerald-800/50">
                <Fingerprint className="w-2.5 h-2.5 text-emerald-400" /> BIOMETRICS
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-950/60 text-amber-300 border border-amber-800/50">
                <Hash className="w-2.5 h-2.5 text-amber-400" /> QUICK PIN
              </span>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-950/60 text-indigo-300 border border-indigo-800/50">
                <ShieldCheck className="w-2.5 h-2.5 text-indigo-400" /> WINDOWS HELLO / TOUCH ID
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-950/60 text-sky-300 border border-sky-800/50">
                <KeyRound className="w-2.5 h-2.5 text-sky-400" /> PASSKEY PROVIDER
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {s.ipAddress && (
            <span className="flex items-center gap-1.5 text-[12px] text-neutral-500 font-mono">
              <Globe className="w-3 h-3 text-neutral-600" />
              {s.ipAddress}
            </span>
          )}
          {location && (
            <span className="flex items-center gap-1.5 text-[12px] text-neutral-500">
              <MapPin className="w-3 h-3 text-neutral-600" />
              {location}
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <span className="flex items-center gap-1.5 text-[11px] text-neutral-600">
            <LogIn className="w-3 h-3" />
            Signed in {formatDate(s.createdAt)}
          </span>
          <span className="flex items-center gap-1.5 text-[11px] text-neutral-600">
            <Clock className="w-3 h-3" />
            Active {relativeTime(s.lastActiveAt ?? s.createdAt)}
          </span>
        </div>
      </div>

      {/* Revoke button */}
      {!s.isCurrent && (
        <div className="flex-shrink-0 self-start">
          <button
            onClick={() => onRevoke(s.sessionId)}
            disabled={!!revoking}
            className="flex items-center gap-1.5 text-[12px] font-medium text-neutral-500 hover:text-red-400 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {isRevoking ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
            {isRevoking ? "Revoking…" : "Revoke"}
          </button>
        </div>
      )}
    </div>
  );
}

// ── Constants ─────────────────────────────────────────────────────────────────

const CLIPBOARD_KEY = (uid: string) => `vaultr_clipboard_clear_s_${uid}`;

// ── Main page ─────────────────────────────────────────────────────────────────

export default function SecuritySettingsPage() {
  const { user } = useAuth();
  const { items, cryptoKey, ensureKdfParams, autoLockMinutes, setAutoLockMinutes, applyRotatedKey } = useVault();

  // Change master password state
  const [oldPw, setOldPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwChanging, setPwChanging] = useState(false);
  const [pwProgress, setPwProgress] = useState(0); 
  const [pwTotal, setPwTotal] = useState(0);
  const [pwDone, setPwDone] = useState(0);
  const [pwMsg, setPwMsg] = useState({ text: "", ok: true });
  const [lastChanged, setLastChanged] = useState<string | null>(null);

  // Clipboard timer
  const [clipboardSecs, setClipboardSecs] = useState<number>(0);

  useEffect(() => {
    if (typeof window === "undefined" || !user?.uid) return;
    const stored = localStorage.getItem(CLIPBOARD_KEY(user.uid));
    if (stored !== null) {
      setClipboardSecs(Number(stored));
    }
  }, [user?.uid]);

  // Session state
  const [sessions, setSessions] = useState<SessionData[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState("");
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokingAll, setRevokingAll] = useState(false);
  const [confirmRevokeAll, setConfirmRevokeAll] = useState(false);

  // Load profile settings
  useEffect(() => {
    if (!user) return;
    const fetchProfile = async () => {
      try {
        const res = await fetch("/api/vault/profile");
        if (res.ok) {
          const data = await res.json();
          if (data.lastPasswordChangedAt) setLastChanged(data.lastPasswordChangedAt);
          if (data.newDeviceEmailAlert !== undefined) setNewDeviceEmailAlert(data.newDeviceEmailAlert);
        }
      } catch (err) {
        console.error("Could not fetch security profile:", err);
      }
    };
    fetchProfile();
  }, [user]);

  // Load provider accounts
  const [accounts, setAccounts] = useState<{ id: string; providerId: string }[]>([]);
  useEffect(() => {
    if (!user) return;
    authClient.listAccounts().then((res) => {
      if (res.data) setAccounts(res.data.map(acc => ({ id: acc.id, providerId: acc.providerId })));
    }).catch(() => {});
  }, [user]);

  // Check platform authenticator support (Windows Hello / Touch ID)
  const [platformAuthAvailable, setPlatformAuthAvailable] = useState(false);
  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.PublicKeyCredential &&
      typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === "function"
    ) {
      window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
        .then(setPlatformAuthAvailable)
        .catch(() => {});
    }
  }, []);

  // Load sessions
  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    setSessionsError("");
    try {
      const res = await fetch("/api/settings/sessions");
      if (!res.ok) throw new Error("Failed to load sessions");
      const data = await res.json();
      setSessions(data.sessions ?? []);
    } catch {
      setSessionsError("Could not load sessions. Try refreshing.");
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) loadSessions();
  }, [user, loadSessions]);

  const saveClipboard = (secs: number) => {
    setClipboardSecs(secs);
    if (user?.uid) {
      if (secs === 0) localStorage.removeItem(CLIPBOARD_KEY(user.uid));
      else localStorage.setItem(CLIPBOARD_KEY(user.uid), String(secs));
    }
  };

  const handleRevoke = async (sessionId: string) => {
    setRevokingId(sessionId);
    try {
      const res = await fetch(`/api/settings/sessions/${sessionId}`, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? "Failed to revoke session");
      }
      setSessions((prev) => prev.filter((s) => s.sessionId !== sessionId));
    } catch (err) {
      console.error("Revoke error:", err);
    } finally {
      setRevokingId(null);
    }
  };

  const handleRevokeAll = async () => {
    setConfirmRevokeAll(false);
    setRevokingAll(true);
    try {
      await fetch("/api/settings/sessions", { method: "DELETE" });
      await loadSessions();
    } finally {
      setRevokingAll(false);
    }
  };

  const handleChangePw = async () => {
    if (!user?.uid) return;
    const signal = getVaultAuthSignal(user.uid);
    if (!signal || signal.aborted) return;
    setPwMsg({ text: "", ok: true });

    if (!oldPw || !newPw || !confirmPw) return setPwMsg({ text: "Please fill in all password fields.", ok: false });
    if (newPw !== confirmPw) return setPwMsg({ text: "New passwords do not match.", ok: false });
    if (newPw.length < 8) return setPwMsg({ text: "New master password must be at least 8 characters.", ok: false });
    if (oldPw === newPw) return setPwMsg({ text: "New master password must differ from the old one.", ok: false });

    setPwChanging(true);
    let submittedSalt: string | null = null;

    try {
      const currentKdf = await ensureKdfParams();
      const oldKey = await deriveKey(oldPw, currentKdf.salt, currentKdf.iterations);

      // Verify old key against any available vault item (active or trash)
      const sampleItem = items.find((i) => !!i.encryptedBlob);
      if (sampleItem) {
        const { decrypt } = await import("@/hooks/useCrypto");
        try {
          await decrypt(oldKey, sampleItem.encryptedBlob);
        } catch {
          setPwMsg({ text: "Old master password is incorrect.", ok: false });
          setPwChanging(false);
          return;
        }
      }

      const nextSalt = generateKdfSalt();
      submittedSalt = nextSalt;
      const nextIterations = VAULTR_KDF_ITERATIONS_V2;
      const newKey = await deriveKey(newPw, nextSalt, nextIterations);

      setPwTotal(items.length);
      setPwDone(0);
      setPwProgress(0);

      const api = new VaultrApiClient({
        baseUrl: typeof window !== "undefined" ? window.location.origin : "",
      });

      const { reEncryptedItems, attachmentsCount, lastPasswordChangedAt: committedAt } = await rotateVaultCredentials({
        oldKey,
        newKey,
        items,
        api,
        kdfIterations: nextIterations,
        kdfSalt: nextSalt,
        signal,
        onItemProgress: (done, total) => {
          setPwDone(done);
          if (total > 0) setPwProgress(Math.round((done / total) * 100));
        },
      });

      if (signal.aborted) return;
      await applyRotatedKey(newKey, { iterations: nextIterations, salt: nextSalt }, reEncryptedItems);

      const now = committedAt || new Date().toISOString();
      setLastChanged(now);

      const activeCount = items.filter(i => !i.deletedAt).length;
      const trashCount = items.filter(i => !!i.deletedAt).length;

      let msgText = `Master password changed. ${reEncryptedItems.length} item(s)`;
      if (attachmentsCount > 0) {
        msgText += ` and ${attachmentsCount} attachment(s)`;
      }
      msgText += " re-encrypted";
      if (trashCount > 0) {
        msgText += ` (${activeCount} active, ${trashCount} in trash).`;
      } else {
        msgText += `.`;
      }

      setOldPw(""); setNewPw(""); setConfirmPw(""); setPwProgress(0);
      setPwMsg({ text: msgText, ok: true });
    } catch (err) {
      const typedErr = err as Error & { commitOutcomeUnknown?: boolean };
      if (typedErr?.commitOutcomeUnknown) {
        try {
          const profRes = await fetch("/api/vault/profile", { credentials: "include" });
          if (profRes.ok) {
            const prof = await profRes.json();
            if (prof?.kdfSalt && prof?.kdfIterations && submittedSalt && prof.kdfSalt === submittedSalt) {
              setPwMsg({
                text: "Master password change completed on the server before the session was interrupted. Please unlock with your new master password.",
                ok: true,
              });
              return;
            }
          }
        } catch {
          // Fall through to honest unknown-outcome message
        }
        setPwMsg({
          text: "Password rotation was interrupted after submission. Verify which master password unlocks your vault before retrying.",
          ok: false,
        });
        return;
      }
      setPwMsg({ text: typedErr?.message || "An error occurred.", ok: false });
    } finally {
      setPwChanging(false);
    }
  };

  const totalCount = items.length;
  const activeCount = items.filter((i) => !i.deletedAt).length;
  const trashCount = items.filter((i) => !!i.deletedAt).length;
  const isVaultLocked = !cryptoKey;

  const [newDeviceEmailAlert, setNewDeviceEmailAlert] = useState(true);
  const [notifSaving, setNotifSaving] = useState(false);

  // Two-Factor Auth state
  const [tfaPassword, setTfaPassword] = useState("");
  const [tfaTotpUri, setTfaTotpUri] = useState<string | null>(null);
  const [tfaBackupCodes, setTfaBackupCodes] = useState<string[]>([]);
  const [tfaVerifyCode, setTfaVerifyCode] = useState("");
  const [tfaBusy, setTfaBusy] = useState(false);
  const [tfaMsg, setTfaMsg] = useState({ text: "", ok: true });
  const [tfaDisableOpen, setTfaDisableOpen] = useState(false);

  const hasCredentialAccount = accounts.some((a) => a.providerId === "credential");

  const tfaManualSecret = React.useMemo(() => {
    if (!tfaTotpUri) return "";
    try {
      return new URL(tfaTotpUri).searchParams.get("secret") || "";
    } catch {
      return "";
    }
  }, [tfaTotpUri]);

  const handleEnableTwoFactor = async () => {
    if (!tfaPassword) {
      setTfaMsg({ text: "Enter your account login password first.", ok: false });
      return;
    }
    setTfaBusy(true);
    setTfaMsg({ text: "", ok: true });
    try {
      const res = await authClient.twoFactor.enable({ password: tfaPassword });
      if (res.error) {
        setTfaMsg({ text: res.error.message || "Could not start 2FA setup.", ok: false });
        return;
      }
      const enableData = res.data;
      if (
        enableData &&
        typeof enableData === "object" &&
        "totpURI" in enableData &&
        typeof enableData.totpURI === "string"
      ) {
        const codes =
          "backupCodes" in enableData && Array.isArray(enableData.backupCodes)
            ? enableData.backupCodes
            : [];
        setTfaTotpUri(enableData.totpURI);
        setTfaBackupCodes(codes);
        setTfaPassword("");
        setTfaVerifyCode("");
      }
    } catch (err) {
      setTfaMsg({ text: (err as Error).message || "Failed to initialize 2FA.", ok: false });
    } finally {
      setTfaBusy(false);
    }
  };

  const handleConfirmTwoFactor = async () => {
    if (!tfaVerifyCode.trim()) return;
    setTfaBusy(true);
    setTfaMsg({ text: "", ok: true });
    try {
      const res = await authClient.twoFactor.verifyTotp({ code: tfaVerifyCode.trim() });
      if (res.error) {
        setTfaMsg({ text: res.error.message || "Invalid 6-digit verification code.", ok: false });
        return;
      }
      setTfaTotpUri(null);
      setTfaVerifyCode("");
      setTfaMsg({ text: "Two-factor authentication is now enabled. Save your backup codes safely.", ok: true });
    } catch (err) {
      setTfaMsg({ text: (err as Error).message || "Verification failed.", ok: false });
    } finally {
      setTfaBusy(false);
    }
  };

  const handleRegenerateBackupCodes = async () => {
    if (!tfaPassword) {
      setTfaMsg({ text: "Enter your account login password to regenerate backup codes.", ok: false });
      return;
    }
    setTfaBusy(true);
    setTfaMsg({ text: "", ok: true });
    try {
      const res = await authClient.twoFactor.generateBackupCodes({ password: tfaPassword });
      if (res.error) {
        setTfaMsg({ text: res.error.message || "Could not regenerate backup codes.", ok: false });
        return;
      }
      setTfaBackupCodes(res.data?.backupCodes ?? []);
      setTfaPassword("");
      setTfaMsg({ text: "New recovery backup codes generated. Previous codes are invalidated.", ok: true });
    } catch (err) {
      setTfaMsg({ text: (err as Error).message || "Failed to regenerate backup codes.", ok: false });
    } finally {
      setTfaBusy(false);
    }
  };

  const handleDisableTwoFactor = async () => {
    if (!tfaPassword) {
      setTfaMsg({ text: "Enter your account login password to disable 2FA.", ok: false });
      return;
    }
    setTfaBusy(true);
    setTfaMsg({ text: "", ok: true });
    try {
      const res = await authClient.twoFactor.disable({ password: tfaPassword });
      if (res.error) {
        setTfaMsg({ text: res.error.message || "Could not disable 2FA.", ok: false });
        return;
      }
      setTfaPassword("");
      setTfaDisableOpen(false);
      setTfaBackupCodes([]);
      setTfaMsg({ text: "Two-factor authentication has been disabled.", ok: true });
    } catch (err) {
      setTfaMsg({ text: (err as Error).message || "Failed to disable 2FA.", ok: false });
    } finally {
      setTfaBusy(false);
    }
  };

  const saveNotifPrefs = async (field: string, value: boolean) => {
    if (!user?.uid) return;
    setNotifSaving(true);
    try {
      await fetch("/api/vault/profile", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: value }),
      });
    } catch (err) {
      console.error("Failed to save preference:", err);
    } finally {
      setNotifSaving(false);
    }
  };

  const otherSessions = sessions.filter((s) => !s.isCurrent);
  const currentSession = sessions.find((s) => s.isCurrent);

  return (
    <div className="pb-20 max-w-5xl mx-auto">
      <div className="mb-10 border-b border-[var(--border)] pb-6">
        <h1 className="text-[22px] font-semibold text-neutral-100">Security</h1>
        <p className="text-[14px] text-neutral-500 mt-1">Change your master password, configure auto-lock, and manage sessions.</p>
      </div>

      {/* ── Master Password ─────────────────────────────────────────────── */}
      <Section title="Master Password" description="Re-derives your AES-256-GCM key and re-encrypts all vault blobs atomically.">
        <FieldBox>
          <div className="space-y-5">
            {isVaultLocked ? (
              <div className="text-[13px] text-amber-500 bg-amber-500/10 border border-amber-500/20 rounded-md px-4 py-3 inline-flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Unlock your vault first before changing the master password.</span>
              </div>
            ) : (
              <>
                {lastChanged && (
                  <p className="text-[12px] text-neutral-500 font-medium">
                    Last changed: <span className="text-neutral-300">{new Date(lastChanged).toLocaleDateString()}</span>
                  </p>
                )}
                <div className="space-y-4">
                  <PasswordInput id="old-pw" value={oldPw} onChange={setOldPw} placeholder="Current master password" />
                  <PasswordInput id="new-pw" value={newPw} onChange={setNewPw} placeholder="New master password (min 8 chars)" />
                  <PasswordInput id="confirm-pw" value={confirmPw} onChange={setConfirmPw} placeholder="Confirm new master password" />
                </div>
                
                {pwChanging && pwTotal > 0 && (
                  <div className="max-w-md pt-2 space-y-1.5">
                    <div className="flex justify-between text-[11px] text-neutral-400 font-medium">
                      <span className="flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Re-encrypting…</span>
                      <span>{pwDone} / {pwTotal}</span>
                    </div>
                    <div className="w-full h-1.5 bg-neutral-800 rounded-full overflow-hidden">
                      <div className="h-full bg-[var(--accent)] transition-all duration-300" style={{ width: `${pwProgress}%` }} />
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-4 pt-2">
                  <Button onClick={handleChangePw} disabled={pwChanging} variant="primary">
                    {pwChanging ? "Changing…" : "Change Password"}
                  </Button>
                  <StatusMsg {...pwMsg} />
                  <span className="text-[12px] text-neutral-500 ml-auto hidden sm:block">
                    {totalCount} item(s) will be re-encrypted{trashCount > 0 ? ` (${activeCount} active, ${trashCount} in trash)` : ""}.
                  </span>
                </div>
              </>
            )}
          </div>
        </FieldBox>
      </Section>

      {/* ── Behavior ────────────────────────────────────────────────────── */}
      <Section title="Behavior" description="Automatically lock your vault or clear your clipboard to prevent unauthorized access.">
        <div className="space-y-6">
          <FieldBox>
            <div className="space-y-4">
              <h3 className="text-[12px] font-semibold text-neutral-400 uppercase tracking-widest flex items-center gap-2">
                <Timer className="w-3.5 h-3.5" /> Auto-Lock Timer
              </h3>
              <div className="flex flex-wrap gap-2">
                {[ { label: "Never", value: 0 }, { label: "5 min", value: 5 }, { label: "15 min", value: 15 }, { label: "30 min", value: 30 }, { label: "1 hour", value: 60 }].map(({ label, value }) => (
                  <LockOption key={value} label={label} active={autoLockMinutes === value} onClick={() => setAutoLockMinutes(value)} />
                ))}
              </div>
            </div>
          </FieldBox>

          <FieldBox>
            <div className="space-y-4">
              <h3 className="text-[12px] font-semibold text-neutral-400 uppercase tracking-widest flex items-center gap-2">
                <Clipboard className="w-3.5 h-3.5" /> Clipboard Auto-Clear
              </h3>
              <div className="flex flex-wrap gap-2">
                {[ { label: "Off", value: 0 }, { label: "30 secs", value: 30 }, { label: "60 secs", value: 60 }].map(({ label, value }) => (
                  <LockOption key={value} label={label} active={clipboardSecs === value} onClick={() => saveClipboard(value)} />
                ))}
              </div>
            </div>
          </FieldBox>
        </div>
      </Section>

      {/* ── Two-Factor Auth ──────────────────────────────────────────────── */}
      <Section title="Two-Factor Auth" description="Protect your account login with an authenticator app (TOTP) and single-use backup codes.">
        <FieldBox>
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {accounts.map((p) => (
                  <span key={p.id} className="text-[12px] font-medium px-3 py-1.5 rounded-lg border border-neutral-700 bg-neutral-800 text-neutral-200">
                    {p.providerId === "google" ? "Google Account" : "Email & Password"}
                  </span>
                ))}
              </div>
              <span
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                  user?.twoFactorEnabled
                    ? "bg-emerald-950/60 text-emerald-400 border-emerald-800/60"
                    : "bg-neutral-900 text-neutral-400 border-neutral-800"
                }`}
              >
                {user?.twoFactorEnabled ? "TOTP 2FA Enabled" : "TOTP 2FA Off"}
              </span>
            </div>

            {!hasCredentialAccount && !user?.twoFactorEnabled ? (
              <p className="text-[13px] text-neutral-400 pt-2 border-t border-neutral-800">
                Link an account login password in{" "}
                <Link href="/settings/account" className="text-neutral-200 underline underline-offset-2 hover:text-white">
                  Account Settings
                </Link>{" "}
                before enabling authenticator 2FA.
              </p>
            ) : tfaTotpUri ? (
              <div className="space-y-4 pt-3 border-t border-neutral-800">
                <p className="text-[13px] text-neutral-300">
                  Scan this QR code with VaultR Authenticator or any TOTP app, then enter the 6-digit code below to activate.
                </p>
                <div className="flex flex-col sm:flex-row gap-5 items-start">
                  <div className="shrink-0 p-2 rounded-xl bg-white">
                    <QrCodeSvg value={tfaTotpUri} size={160} />
                  </div>
                  <div className="space-y-3 flex-1 min-w-0">
                    {tfaManualSecret && (
                      <div className="space-y-1">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Manual Setup Key</span>
                        <div className="font-mono text-[12px] text-neutral-200 bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 break-all select-all">
                          {tfaManualSecret}
                        </div>
                      </div>
                    )}
                    <div className="space-y-2 max-w-xs">
                      <Input
                        value={tfaVerifyCode}
                        onChange={(e) => setTfaVerifyCode(e.target.value)}
                        placeholder="Enter 6-digit code"
                        maxLength={6}
                        className="font-mono tracking-widest bg-neutral-950 border-neutral-800"
                      />
                      <div className="flex gap-2">
                        <Button onClick={handleConfirmTwoFactor} disabled={tfaBusy || tfaVerifyCode.trim().length < 6} variant="primary">
                          {tfaBusy ? "Verifying…" : "Verify & Activate"}
                        </Button>
                        <Button onClick={() => { setTfaTotpUri(null); setTfaVerifyCode(""); }} variant="ghost">
                          Cancel
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : user?.twoFactorEnabled ? (
              <div className="space-y-4 pt-3 border-t border-neutral-800">
                <div className="space-y-3">
                  <PasswordInput
                    id="tfa-manage-pw"
                    value={tfaPassword}
                    onChange={setTfaPassword}
                    placeholder="Account login password (required to manage 2FA)"
                  />
                  <div className="flex flex-wrap gap-3">
                    <Button onClick={handleRegenerateBackupCodes} disabled={tfaBusy || !tfaPassword} variant="ghost">
                      Regenerate Backup Codes
                    </Button>
                    {!tfaDisableOpen ? (
                      <Button onClick={() => setTfaDisableOpen(true)} variant="danger">
                        Disable TOTP 2FA
                      </Button>
                    ) : (
                      <>
                        <Button onClick={handleDisableTwoFactor} disabled={tfaBusy || !tfaPassword} variant="danger">
                          {tfaBusy ? "Disabling…" : "Confirm Disable 2FA"}
                        </Button>
                        <Button onClick={() => setTfaDisableOpen(false)} variant="ghost">
                          Cancel
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3 pt-3 border-t border-neutral-800">
                <PasswordInput
                  id="tfa-enable-pw"
                  value={tfaPassword}
                  onChange={setTfaPassword}
                  placeholder="Account login password to begin setup"
                />
                <Button onClick={handleEnableTwoFactor} disabled={tfaBusy || !tfaPassword} variant="primary">
                  {tfaBusy ? "Setting up…" : "Set up Authenticator App (2FA)"}
                </Button>
              </div>
            )}

            {tfaBackupCodes.length > 0 && (
              <div className="p-4 rounded-xl border border-amber-800/40 bg-amber-950/15 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-amber-300">
                    Recovery Backup Codes (save these safely)
                  </span>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(tfaBackupCodes.join("\n"))}
                    className="text-[11px] font-medium text-neutral-300 hover:text-white underline underline-offset-2"
                  >
                    Copy all
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-[12px] text-neutral-200">
                  {tfaBackupCodes.map((code) => (
                    <span key={code} className="bg-neutral-950 border border-neutral-800 rounded px-2.5 py-1 text-center select-all">
                      {code}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <StatusMsg {...tfaMsg} />
          </div>
        </FieldBox>
      </Section>

      {/* ── Sessions & Devices ───────────────────────────────────────────── */}
      <Section
        title="Sessions & Devices"
        description={`All active sessions for your account. Sessions idle for more than ${VAULTR_SESSION_DURATION_DAYS} days are auto-removed.`}
      >
        <div className="space-y-4">
          {/* Header row with actions */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-[12px] text-neutral-500">
                {sessionsLoading ? "Loading…" : `${sessions.length} active session${sessions.length !== 1 ? "s" : ""}`}
              </span>
              <button
                onClick={loadSessions}
                disabled={sessionsLoading}
                className="text-neutral-600 hover:text-neutral-300 transition-colors disabled:opacity-40"
                title="Refresh sessions"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${sessionsLoading ? "animate-spin" : ""}`} />
              </button>
            </div>

            {otherSessions.length > 0 && (
              <button
                onClick={() => setConfirmRevokeAll(true)}
                disabled={revokingAll}
                className="flex items-center gap-1.5 text-[12px] font-medium text-red-500 hover:text-red-400 transition-colors disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Sign out all other devices ({otherSessions.length})
              </button>
            )}
          </div>

          {/* Confirm revoke all dialog */}
          {confirmRevokeAll && (
            <div className="p-5 rounded-xl border border-red-900/30 bg-red-950/20 space-y-4">
              <p className="text-[13px] text-red-400 font-medium">
                This will sign you out from {otherSessions.length} other device{otherSessions.length !== 1 ? "s" : ""}. Are you sure?
              </p>
              <div className="flex gap-3">
                <Button onClick={handleRevokeAll} variant="danger" disabled={revokingAll}>
                  {revokingAll ? "Revoking…" : "Yes, sign out all"}
                </Button>
                <Button onClick={() => setConfirmRevokeAll(false)} variant="ghost">Cancel</Button>
              </div>
            </div>
          )}

          {/* Error state */}
          {sessionsError && (
            <div className="flex items-center gap-2 text-[13px] text-red-400 bg-red-950/20 border border-red-900/30 rounded-xl px-4 py-3">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {sessionsError}
            </div>
          )}

          {/* Loading skeleton */}
          {sessionsLoading && !sessionsError && (
            <div className="space-y-3">
              {[0, 1].map((i) => (
                <div key={i} className="h-24 rounded-xl border border-neutral-800/60 bg-neutral-900/30 animate-pulse" />
              ))}
            </div>
          )}

          {/* Session list */}
          {!sessionsLoading && !sessionsError && (
            <div className="space-y-3">
              {/* Current session always first */}
              {currentSession && (
                <SessionCard
                  s={currentSession}
                  onRevoke={handleRevoke}
                  revoking={revokingId}
                  platformAuthAvailable={platformAuthAvailable}
                />
              )}
              {otherSessions.map((s) => (
                <SessionCard
                  key={s.sessionId}
                  s={s}
                  onRevoke={handleRevoke}
                  revoking={revokingId}
                />
              ))}
              {sessions.length === 0 && (
                <div className="text-center py-8 text-[13px] text-neutral-600">
                  No active sessions found.
                </div>
              )}
            </div>
          )}
        </div>
      </Section>

      {/* ── Security Alerts ──────────────────────────────────────────────── */}
      <Section title="Security Alerts" description="Get notified when your account is accessed from a new device.">
        <FieldBox>
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-[12px] font-semibold text-neutral-400 uppercase tracking-widest">Notifications</h3>
              {notifSaving && <span className="text-[11px] text-neutral-500 flex items-center gap-1.5"><Loader2 className="w-3 h-3 animate-spin" />Saving</span>}
            </div>
            
            <div className="space-y-4">
              {[
                { label: "Email alerts for new sign-ins", key: "newDeviceEmailAlert" as const, val: newDeviceEmailAlert, set: setNewDeviceEmailAlert },
              ].map(({ label, key, val, set }) => (
                <label key={key} className="flex items-center gap-4 cursor-pointer group relative">
                  <div className="relative w-[36px] h-[20px]">
                    <input type="checkbox" checked={val} onChange={(e) => { set(e.target.checked); saveNotifPrefs(key, e.target.checked); }} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10" />
                    <div className={`w-[36px] h-[20px] rounded-full transition-colors relative border ${
                      val 
                        ? "bg-[var(--accent)] border-[var(--accent)]" 
                        : "bg-neutral-900 border-neutral-700 group-hover:border-neutral-500"
                    }`}>
                      <div className={`absolute top-[2px] w-[14px] h-[14px] rounded-full transition-all shadow-sm ${
                        val 
                          ? "bg-[var(--bg)] left-[18px]" 
                          : "bg-neutral-500 left-[2px] group-hover:bg-neutral-300"
                      }`} />
                    </div>
                  </div>
                  
                  <span className="text-[13px] text-neutral-300 group-hover:text-neutral-100 transition-colors font-medium">{label}</span>
                </label>
              ))}
            </div>
          </div>
        </FieldBox>
      </Section>
    </div>
  );
}
