"use client";

/**
 * src/hooks/useAuth.ts
 *
 * Auth hook — exposes identical API surface as the old version
 * so that all 30+ call sites across the app need zero changes.
 *
 * Internals now use Better Auth instead of Better Auth.
 *
 * API surface (unchanged):
 *   { user, isAdmin, isAdminLoading, isAuthLoading, isAuthenticating,
 *     error, login, register, googleLogin, resetPassword, logout }
 */

import React, { useState, useEffect, useLayoutEffect, useCallback } from "react";
import { authClient } from "@/lib/auth/auth-client";
import { endVaultAuthSession, observeVaultAuthUser } from "@/hooks/useVaultSession";

// ─── Friendly error messages ──────────────────────────────────────────────────

function friendly(err: unknown): string {
  if (!err) return "An unexpected error occurred.";

  let rawMessage = "";
  if (typeof err === "string") {
    rawMessage = err;
  } else if (typeof err === "object" && "message" in err) {
    rawMessage = String((err as { message: unknown }).message || "");
  } else if (typeof err === "object" && "error" in err) {
    const e = (err as { error: unknown }).error;
    if (typeof e === "string") rawMessage = e;
    else if (typeof e === "object" && e && "message" in e) rawMessage = String((e as { message: unknown }).message || "");
  }

  const msg = rawMessage.toLowerCase();
  if (msg.includes("invalid email") || msg.includes("invalid credentials"))
    return "Incorrect email or password.";
  if (msg.includes("user not found"))
    return "No account found with that email address.";
  if (msg.includes("email already"))
    return "An account with this email address already exists.";
  if (msg.includes("password must be") || msg.includes("password is too short") || msg.includes("password at least") || msg.includes("at least 8"))
    return "Password must be at least 8 characters.";
  if (msg.includes("network") || msg.includes("fetch"))
    return "Network error — check your connection.";

  if (rawMessage.trim()) return rawMessage;
  return "Something went wrong. Try again.";
}

// ─── Avatar URL rewriter (client-side) ────────────────────────────────────────
// session.user.image may contain old internal MinIO URLs (http://minio:9000/...)
// or a previous public MinIO domain. Rewrite them to the app proxy path so the
// browser fetches via /api/avatars/ instead of hitting MinIO directly.
function isHostnameOrSubdomain(hostname: string, root: string): boolean {
  const clean = hostname.toLowerCase();
  return clean === root || clean.endsWith(`.${root}`);
}

const SAFE_RASTER_DATA_IMAGE_RE =
  /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$/i;

function rewriteAvatarUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  if (SAFE_RASTER_DATA_IMAGE_RE.test(trimmed)) {
    return trimmed;
  }

  // Already relative proxy path — leave as-is
  if (trimmed.startsWith("/api/avatars/")) return trimmed;

  try {
    const parsed = trimmed.startsWith("/")
      ? new URL(trimmed, "https://vaultr.local")
      : new URL(trimmed);

    const isRelative = trimmed.startsWith("/");
    if (!isRelative && parsed.protocol === "https:" && isHostnameOrSubdomain(parsed.hostname, "googleusercontent.com")) {
      return parsed.href;
    }

    const apiIdx = parsed.pathname.indexOf("/api/avatars/");
    if (apiIdx !== -1) {
      return parsed.pathname.slice(apiIdx);
    }

    const directIdx = parsed.pathname.indexOf("/avatars/");
    if (directIdx !== -1) {
      const remainder = parsed.pathname.slice(directIdx + "/avatars/".length);
      if (remainder) {
        return `/api/avatars/${remainder}`;
      }
    }

    if (isRelative) {
      return trimmed;
    }

    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

// ─── Types ────────────────────────────────────────────────────────────────────

// Expose a shape compatible with what the rest of the app expects.
// Previously this was Better Auth User type — now we use Better Auth's user.
export interface AppUser {
  id: string;         // replaces Better Auth UID
  uid: string;        // alias for id — keeps old call sites working without changes
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  twoFactorEnabled: boolean;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

const PENDING_PROFILE_KEY = "vaultr_pending_profile";

interface PendingProfileSync {
  email: string;
  firstName?: string;
  displayName?: string;
}

let pendingProfileSyncInFlight: Promise<void> | null = null;

function writePendingProfile(payload: PendingProfileSync): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PENDING_PROFILE_KEY, JSON.stringify(payload));
  } catch { /* ignore storage errors */ }
}

function readPendingProfile(): PendingProfileSync | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(PENDING_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingProfileSync>;
    if (!parsed || typeof parsed.email !== "string") return null;
    return {
      email: parsed.email.toLowerCase(),
      ...(typeof parsed.firstName === "string" && parsed.firstName ? { firstName: parsed.firstName } : {}),
      ...(typeof parsed.displayName === "string" && parsed.displayName ? { displayName: parsed.displayName } : {}),
    };
  } catch {
    return null;
  }
}

function clearPendingProfile(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(PENDING_PROFILE_KEY);
  } catch { /* ignore */ }
}

async function syncPendingProfileForEmail(email: string): Promise<void> {
  if (pendingProfileSyncInFlight) return pendingProfileSyncInFlight;
  const run = (async () => {
    const pending = readPendingProfile();
    if (!pending || pending.email !== email.trim().toLowerCase()) return;
    if (!pending.firstName && !pending.displayName) {
      clearPendingProfile();
      return;
    }

    try {
      const res = await fetch("/api/vault/profile", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(pending.firstName ? { firstName: pending.firstName } : {}),
          ...(pending.displayName ? { displayName: pending.displayName } : {}),
        }),
      });
      if (res.ok || res.status === 400) {
        clearPendingProfile();
      }
    } catch {
      // Keep pending payload so it retries once authenticated session/network recovers
    }
  })().finally(() => {
    pendingProfileSyncInFlight = null;
  });
  pendingProfileSyncInFlight = run;
  return run;
}

// Watch auth even on routes where the vault provider is unmounted.
export function VaultAuthObserver() {
  const { data: session, isPending } = authClient.useSession();
  const uid = session?.user?.id ?? null;
  const email = session?.user?.email ?? null;
  useLayoutEffect(() => {
    if (!isPending) observeVaultAuthUser(uid);
  }, [uid, isPending]);
  useEffect(() => {
    if (!isPending && uid && email) {
      void syncPendingProfileForEmail(email);
    }
  }, [isPending, uid, email]);
  return null;
}

export const useAuth = () => {
  const { data: session, isPending: isSessionPending } = authClient.useSession();

  const [isAdmin,          setIsAdmin]          = useState(false);
  const [isAdminLoading,   setIsAdminLoading]   = useState(true);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [twoFactorPending, setTwoFactorPending] = useState(false);
  const [error,            setError]            = useState<string | null>(null);

  // Map Better Auth session user → AppUser shape with useMemo to prevent infinite loops
  const user: AppUser | null = React.useMemo(() => {
    return session?.user
      ? {
          id:               session.user.id,
          uid:              session.user.id,   // alias — keeps old code working
          email:            session.user.email ?? null,
          displayName:      session.user.name  ?? null,
          photoURL:         rewriteAvatarUrl(session.user.image),
          twoFactorEnabled: Boolean((session.user as { twoFactorEnabled?: boolean }).twoFactorEnabled),
        }
      : null;
  }, [session?.user]);

  const isAuthLoading = isSessionPending;
  const isImpersonating = !!(session?.session as any)?.impersonatedBy;

  // ── Check admin role whenever session updates ───────────────────────────────
  useEffect(() => {
    // Wait until base session finishes loading
    if (isSessionPending) return;

    if (!user?.id) {
      setIsAdmin(false);
      setIsAdminLoading(false);
      return;
    }

    // Better Auth's admin plugin attaches 'role' to the user object directly.
    // We check it synchronously to prevent the UI from getting stuck on a loading screen.
    const role = (session?.user as any)?.role;
    if (role === "admin") {
      setIsAdmin(true);
      setIsAdminLoading(false);
      return;
    }

    // Fallback (just in case the plugin fails to attach role)
    setIsAdminLoading(true);
    fetch("/api/auth/me", { credentials: "include" })
      .then((r) => r.json())
      .then((data: { role?: string }) => {
        setIsAdmin(data?.role === "admin");
      })
      .catch(() => setIsAdmin(false))
      .finally(() => setIsAdminLoading(false));
  }, [user?.id, session?.user, isSessionPending]);

  // ── Auth actions ────────────────────────────────────────────────────────────

  const login = useCallback(async (email: string, pass: string) => {
    setIsAuthenticating(true);
    setError(null);
    setTwoFactorPending(false);
    try {
      const result = await authClient.signIn.email({ email, password: pass });
      if (result.error) {
        setError(friendly(result.error));
      } else if ((result.data as { twoFactorRedirect?: boolean } | null)?.twoFactorRedirect) {
        setTwoFactorPending(true);
      }
    } catch (err) {
      setError(friendly(err));
    } finally {
      setIsAuthenticating(false);
    }
  }, []);

  const verifyTwoFactorCode = useCallback(
    async (code: string, isBackupCode = false, trustDevice = true): Promise<boolean> => {
      setIsAuthenticating(true);
      setError(null);
      try {
        const result = isBackupCode
          ? await authClient.twoFactor.verifyBackupCode({ code: code.trim(), trustDevice })
          : await authClient.twoFactor.verifyTotp({ code: code.trim(), trustDevice });
        if (result.error) {
          setError(friendly(result.error));
          return false;
        }
        setTwoFactorPending(false);
        return true;
      } catch (err) {
        setError(friendly(err));
        return false;
      } finally {
        setIsAuthenticating(false);
      }
    },
    []
  );

  const cancelTwoFactor = useCallback(() => {
    setTwoFactorPending(false);
    setError(null);
  }, []);

  const register = useCallback(
    async (
      email: string,
      pass: string,
      firstName?: string,
      username?: string
    ) => {
      setIsAuthenticating(true);
      setError(null);
      try {
        const cleanEmail = email.trim().toLowerCase();
        const cleanFirst = firstName?.trim() || "";
        const cleanUser = username?.trim() || "";
        const displayName = cleanUser || cleanFirst || "";

        const result = await authClient.signUp.email({
          email,
          password: pass,
          name: displayName,
        });
        if (result.error) {
          setError(friendly(result.error));
        } else if (cleanFirst || cleanUser) {
          writePendingProfile({
            email: cleanEmail,
            ...(cleanFirst ? { firstName: cleanFirst } : {}),
            ...(displayName ? { displayName } : {}),
          });
          // Sync now if verification isn't pending; otherwise VaultAuthObserver retries after verified sign-in
          const hasImmediateToken = Boolean((result.data as { token?: string | null } | null)?.token);
          if (hasImmediateToken) {
            await syncPendingProfileForEmail(cleanEmail);
          }
        }
      } catch (err) {
        setError(friendly(err));
      } finally {
        setIsAuthenticating(false);
      }
    },
    []
  );

  const googleLogin = useCallback(async () => {
    setIsAuthenticating(true);
    setError(null);
    try {
      // Better Auth uses redirect for OAuth — this will navigate away then return
      await authClient.signIn.social({ provider: "google" });
    } catch (err) {
      setError(friendly(err));
      setIsAuthenticating(false);
    }
    // Note: setIsAuthenticating(false) not needed here — page will redirect
  }, []);

  const resetPassword = useCallback(async (email: string): Promise<boolean> => {
    setError(null);
    try {
      const result = await authClient.requestPasswordReset({
        email,
        redirectTo: `${typeof window !== "undefined" ? window.location.origin : (process.env.NEXT_PUBLIC_APP_URL ?? "")}/auth/reset-password`,
      });
      if (result.error) {
        setError(friendly(result.error));
        return false;
      }
      return true;
    } catch (err) {
      setError(friendly(err));
      return false;
    }
  }, []);

  const logout = useCallback(async () => {
    const resume = user?.id ? endVaultAuthSession(user.id) : undefined;
    try {
      const result = await authClient.signOut();
      if (result.error) resume?.();
    } catch (err) {
      resume?.();
      throw err;
    }
  }, [user?.id]);

  const stopImpersonating = useCallback(async () => {
    const result = await authClient.admin.stopImpersonating();
    if (!result.error && user?.id) endVaultAuthSession(user.id);
    window.location.href = "/admin/users";
  }, [user?.id]);

  return {
    user,
    isAdmin,
    isAdminLoading,
    isAuthLoading,
    isAuthenticating,
    twoFactorPending,
    error,
    login,
    verifyTwoFactorCode,
    cancelTwoFactor,
    register,
    googleLogin,
    resetPassword,
    logout,
    isImpersonating,
    stopImpersonating,
  };
};
