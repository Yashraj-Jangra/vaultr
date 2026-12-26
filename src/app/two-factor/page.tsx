"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { authClient } from "@/lib/auth/auth-client";
import { ShieldCheck, KeyRound, ArrowRight, AlertCircle } from "lucide-react";

export default function TwoFactorPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [useBackup, setUseBackup] = useState(false);
  const [trustDevice, setTrustDevice] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = useBackup
        ? await authClient.twoFactor.verifyBackupCode({ code: code.trim(), trustDevice })
        : await authClient.twoFactor.verifyTotp({ code: code.trim(), trustDevice });
      if (res.error) {
        setError(res.error.message || "Invalid verification code.");
      } else {
        router.replace("/vault");
      }
    } catch (err) {
      setError((err as Error).message || "Verification failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#050507] text-neutral-100">
      <div className="w-full max-w-md bg-[#0d0d10] border border-neutral-800/80 rounded-2xl p-8 shadow-2xl space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-6 h-6 text-emerald-400" />
          </div>
          <h1 className="text-xl font-bold text-white">Two-Factor Authentication</h1>
          <p className="text-xs text-neutral-400">
            {useBackup
              ? "Enter a single-use recovery backup code to continue."
              : "Enter the 6-digit code from your authenticator app."}
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="relative">
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={useBackup ? "Backup code (e.g. aBcDe-12345)" : "6-digit code"}
              required
              autoFocus
              className="w-full bg-[#141418] border border-neutral-800 rounded-xl px-4 py-3 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-neutral-500 pr-10"
            />
            <KeyRound className="w-4 h-4 text-neutral-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <label className="flex items-center gap-2 text-xs text-neutral-400 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={trustDevice}
              onChange={(e) => setTrustDevice(e.target.checked)}
              className="rounded border-neutral-700 bg-neutral-900"
            />
            Trust this device for 30 days
          </label>

          <button
            type="submit"
            disabled={submitting || !code.trim()}
            className="w-full py-3 bg-white text-black font-semibold rounded-xl text-sm hover:bg-neutral-200 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {submitting ? "Verifying…" : <>Continue <ArrowRight className="w-4 h-4" /></>}
          </button>
        </form>

        <div className="flex items-center justify-between text-xs pt-2 border-t border-neutral-800/80">
          <button
            type="button"
            onClick={() => { setUseBackup((v) => !v); setCode(""); }}
            className="text-neutral-400 hover:text-neutral-200 transition-colors cursor-pointer"
          >
            {useBackup ? "Use authenticator app" : "Use backup code"}
          </button>
          <Link href="/auth" className="text-neutral-500 hover:text-neutral-300 transition-colors">
            ← Back to sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
