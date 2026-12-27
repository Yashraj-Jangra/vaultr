"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ChevronLeft,
  Sparkles,
  Shield,
  Zap,
  Smartphone,
  Puzzle,
  Wrench,
  Tag,
  CheckCircle2,
  Calendar,
} from "lucide-react";
import { VAULTR_EDITION } from "@vaultr/core";

interface ChangeItem {
  type: "feature" | "security" | "performance" | "mobile" | "extension" | "fix";
  text: string;
}

interface Release {
  version: string;
  codename: string;
  date: string;
  tagline: string;
  isLatest?: boolean;
  changes: ChangeItem[];
}

const RELEASES: Release[] = [
  {
    version: "v0.2.15",
    isLatest: true,
    codename: "Zero-Knowledge Hardening, KDF v2 & Passkey Security",
    date: "December 27, 2026",
    tagline: "PBKDF2 600k KDF v2 Migration, Non-Extractable Session Keys, Atomic Vault Rotation, Self-Serve 2FA & Cross-Platform Security Hardening",
    changes: [
      { type: "security", text: "KDF v2 & Portable Encrypted Backups: Upgraded default PBKDF2-SHA-256 work factor to 600,000 iterations with per-user salts (vaultr-enc2) while preserving legacy v1 backup decryption." },
      { type: "security", text: "Non-Extractable Session Keys: Replaced plaintext master password caching in Web sessionStorage and Extension storage with WebCrypto IndexedDB CryptoKeys bound to ephemeral per-tab tokens (Web) or a shared chrome.storage.session token (Extension), validated against server KDF metadata." },
      { type: "security", text: "Atomic Credential Rotation: Rebuilt master password rotation across Web, Extension, and Mobile with staged >250-item batch manifests, signed single-use attachment stage claims, durable cleanup records, and pre-commit abort checks (upgrade server instances atomically rather than rolling mixed versions)." },
      { type: "security", text: "Extension WebAuthn & Autofill Isolation: Verified trusted tab origins via runtime ports bound to document lifecycle and moved passkey confirmation out of page-accessible Shadow DOM into extension UI; adopted full public suffix boundaries and invalidated open popout state on lock." },
      { type: "security", text: "Admin, Backup & Conditional Write Hardening: Added atomic backup writes with TLS verification, transactional folder locks with canonical path propagation, and conditional expectedUpdatedAt item writes to prevent lost updates across devices." },
      { type: "mobile", text: "Android Native Autofill & Auth Hardening: Migrated native credential storage to EncryptedSharedPreferences, enforced FLAG_SECURE and exported activity guards, implemented onSaveRequest, prevented expired session revival on resume, and added native 2FA support." },
      { type: "feature", text: "Self-Serve TOTP 2FA & Consolidated Generator: Added TOTP QR setup and backup codes on Web, centralized password/passphrase generation with the 7,776-word EFF wordlist in @vaultr/core, and tightened password/alert hardening." },
      { type: "extension", text: "Marketplace & Theme Icon Contrast Fix: Replaced white-on-transparent extension icons with dark squircle badge PNGs across manifest, popup, and Edge Store assets for light and dark UI visibility." },
    ],
  },
  {
    version: "v0.2.14",
    codename: "GitHub Releases Update Engine & Direct APK Handoff",
    date: "December 13, 2026",
    tagline: "Automated GitHub Releases Checking, Sleek Update Prompt Modal, Software Updates Settings Page & Cross-Client Parity",
    changes: [
      { type: "feature", text: "Shared GitHub Releases Engine: Added SemVer 2.0 comparison, ETag conditional polling, release asset prioritization, and strict HTTPS GitHub URL verification in @vaultr/core." },
      { type: "mobile", text: "Sleek Update Available Modal: Non-intrusive post-unlock popup showing version delta, release highlights, Remind Later snooze, and per-version skip controls." },
      { type: "mobile", text: "Software Updates Settings Screen: Dedicated page showing installed build metadata, last checked timestamp, release notes, manual check trigger, and direct external browser APK download via native Linking." },
      { type: "extension", text: "Extension About Updates: Added GitHub Releases update detection, cached notification badge, and direct ZIP/APK download actions inside About VaultR & Resources." },
      { type: "feature", text: "Web About Releases Check: Added live latest GitHub Release check and direct APK/Releases links on /settings/about." },
    ],
  },
  {
    version: "v0.2.13",
    codename: "Android 15 Passkeys & Rate Limit Hardening",
    date: "November 23, 2026",
    tagline: "Native Android 14/15 FIDO2 Passkeys, Credential Manager Auto-Ingestion, Zero-Loop API Rate Limiting & Mobile Keyboard Inset Parity",
    changes: [
      { type: "security", text: "Android 14/15 Credential Manager: Native WebAuthn passkey registration & authentication support with RFC 4648 Base64URL compliance and origin resolution." },
      { type: "mobile", text: "Staged Passkey Persistence: Zero-data-loss pending passkey queue in SharedPreferences, auto-ingesting native passkeys into encrypted vault entries upon unlock." },
      { type: "feature", text: "In-App Passkey Generation: Instant FIDO2 ECDSA P-256 keypair generation natively via Android bridge and WebCrypto fallback with full RP ID / Credential ID inspection parity." },
      { type: "security", text: "Zero-Loop API Rate Limiting: Fixed multi-bucket evaluation bug in proxy middleware, isolated /api/vault/items from general API exhaustion, and exempted cached image proxies (/api/favicon, /api/avatars)." },
      { type: "mobile", text: "Mobile Keyboard Avoidance: Switched KeyboardAvoidingView to native resize mode on Android and enabled automaticallyAdjustKeyboardInsets so form fields stay fully visible above the keyboard." },
      { type: "performance", text: "Robust Client IP Resolution: Multi-tier proxy header fallbacks preventing IP collapse to 'unknown' across dev environments and Docker containers." },
      { type: "extension", text: "Extension Unlock Optimization: Single-turn payload delivery on vault unlock, eliminating redundant post-unlock network queries." },
    ],
  },
  {
    version: "v0.2.12",
    codename: "Standalone Pop-out Mode & In-Page Autofill Orchestration",
    date: "November 1, 2026",
    tagline: "Standalone Pop-out Extension Window, Locked Autofill Detection & Unlock Prompt, Tab Resolution Parity & UI Modernization",
    changes: [
      { type: "extension", text: "Standalone Pop-out Window Mode: Detachable extension window with centered positioning, single-instance reuse, and fluid responsive styling." },
      { type: "security", text: "Locked Vault In-Page Detection: Intelligent password field detection on active web pages even when vault is locked, with instant 1-tap unlock prompt." },
      { type: "extension", text: "Reactive Post-Unlock Autofill: Instantaneous form field population via VAULT_UNLOCKED broadcast without requiring page refresh." },
      { type: "fix", text: "Multi-Tier Web Tab Resolution: 5-tier active browser window and tab discovery engine resolving target pages seamlessly in standalone pop-out mode." },
      { type: "extension", text: "Obsidian Theme Locked Prompt: Sleek dark obsidian prompt card with radiant silver emblem, status badge, and high-contrast invert action pill." },
      { type: "feature", text: "Passkey Field Harmonization: Unified passkey credential styling, sizing hierarchy, and section borders across Web App and Browser Extension." },
      { type: "extension", text: "Password Generator & Settings Redesign: Minimalist div-free layout with colored character distinctions (letters, numbers, symbols) and light/dark theme contrast polish." },
      { type: "fix", text: "Form Autofill Prioritization: Intelligent field scoring prioritizing login password and username inputs over auxiliary search bars." },
    ],
  },
  {
    version: "v0.2.11",
    codename: "Passkeys, Standalone Release & Quick PIN Ecosystem",
    date: "September 19, 2026",
    tagline: "FIDO2 WebAuthn Passkeys across Web, Android & Extension, Standalone Hermes Release Pipeline, Quick PIN & Extension Redesign",

    changes: [
      { type: "security", text: "FIDO2 WebAuthn Passkeys: End-to-end passkey creation and assertion across Web, Browser Extension, and native Android 14+ Credential Manager." },
      { type: "mobile", text: "Standalone Production Android Build: Offline Hermes bytecode pre-compilation, native C++ architecture linking, and private keystore release signing." },
      { type: "security", text: "Quick PIN Fast Unlock: 4/6-digit Quick PIN with PBKDF2 key derivation, lockout defense, and cipher scramble animation across Extension and Mobile." },
      { type: "extension", text: "Browser Extension Redesign: Sectioned sidebar settings, 600px extended height, adjustable width, and mobile-style transition animations." },
      { type: "fix", text: "Mobile Google OAuth Resolution: RFC 1918 private LAN IP normalization to localhost via reverse proxy on Android and reversed client ID PKCE scheme on iOS." },
      { type: "extension", text: "In-Extension Master Password Change: Direct master password rotation with zero-knowledge vault re-encryption directly inside the extension popup." },
      { type: "fix", text: "Admin Cascading Purge: Automatic S3 cleanup of orphaned file attachments and user avatars upon account deletion." },
    ],
  },
  {
    version: "v0.2.10",
    codename: "Card Back Realism, Tactile Dialogs & Brand Geometry",
    date: "September 12, 2026",
    tagline: "Realistic Physical Card Backs, Apple-Grade Modal Motion, Action-Prioritized Dialogs & Calibrated Launcher Assets",
    changes: [
      { type: "feature", text: "Authentic Credit Card Back Face: Lifelike signature strip, authorized signature label, CVV box, realistic contactless wave symbol, and easter-egg banking micro-text." },
      { type: "feature", text: "Tactile Dialog Architecture: Re-engineered confirmation dialogs with clear action hierarchy (solid red top action container, subordinated dark cancel container)." },
      { type: "mobile", text: "Apple-Grade Modal Motion: Buttery-smooth cubic-bezier transitions (0.16, 1, 0.3, 1) over 240ms with synchronized glide, eliminating spring oscillation." },
      { type: "mobile", text: "Lock Icon Centering & Launcher Geometry: Recalibrated SVG translation matrices to center lock mark on V-tip and keyhole; tuned 55% safe-zone scale on squircle/circle launchers." },
      { type: "feature", text: "Silent Field Click-to-Copy: 1-tap clipboard copy on preview card numbers, cardholder names, and expiry dates with instant micro-toast feedback." },
      { type: "fix", text: "Mobile Dialog Guard Audit: Added confirmation guards to critical actions including item deletion, unsaved edits back-swipes, and account sign-out." },
      { type: "performance", text: "Pre-Compiled Android Release Build: Standalone production APK with Hermes offline bundle and native C++ optimizations." },
    ],
  },
  {
    version: "v0.2.9",
    codename: "Fluid Motion & Native Predictive Back",
    date: "September 11, 2026",
    tagline: "Android 14+ System Predictive Back, 3D Card Physics, Folder Dynamics & Micro-Interactions",
    changes: [
      { type: "mobile", text: "Native Android 14+ Predictive Back: Built-in Kotlin OnBackAnimationCallback bridge with smooth real-time touch tracking." },
      { type: "mobile", text: "Vault Depth Lift: Custom 3D perspective scale-down and opacity decay dismiss transition for item details and edit forms." },
      { type: "mobile", text: "Folder Drill-Down Slide: Seamless 1:1 horizontal slide reveals parent lists cleanly without background parallax jumps." },
      { type: "feature", text: "Interactive 3D Card Dynamics: Physical touch-following card tilt, holographic glare refraction, and 180° front-to-back flip." },
      { type: "feature", text: "Apple-Style Folder Dynamics: Smooth accordion expansion with 3D flap rotation on sub-folder navigation." },
      { type: "performance", text: "Shimmering Skeleton Loader: Low-latency placeholder skeleton animation during vault item decryption and loading." },
      { type: "feature", text: "2FA Ring Countdown: Continuous circular SVG timer with heartbeat warning pulse on expiring codes." },
      { type: "feature", text: "Password Generator Scramble: Dynamic cipher text scramble cascade and 360° spin refresh control." },
      { type: "feature", text: "Physics Form Controls: Reanimated 3 spring toggle with thumb-stretch dynamics and progressive liquid password strength bar." },
      { type: "fix", text: "Screen Navigation Isolation: Focus-scoped gesture listeners preventing multi-screen back pops and double-transition glitches." },
    ],
  },
  {
    version: "v0.2.8",
    codename: "Architecture Hardening & Security Best Practices",
    date: "September 8, 2026",
    tagline: "API Rate Limiting, Distributed OTP Persistence, S3 Upload Rollback & Optimistic State Sync",
    changes: [
      { type: "security", text: "Zero-dependency API rate limiting: Sliding-window rate limiter protecting OTP distribution, verification, and scheduled deletion endpoints." },
      { type: "security", text: "Distributed OTP persistence: Migrated one-time codes from transient memory to PostgreSQL verification storage, ensuring resilience across serverless cold starts." },
      { type: "security", text: "Credential log sanitization: Removed raw authorization header and session cookie logging from authentication verification routes." },
      { type: "fix", text: "Transactional S3 rollback: Guaranteed zero orphaned storage objects by rolling back S3/MinIO binaries on database insertion failures, with TOCTOU quota protection." },
      { type: "performance", text: "Optimistic batch mutations: Instantaneous UI updates for multi-item purge, trash, restore, and favorites, with server-side batch handling." },
      { type: "performance", text: "HIBP k-anonymity memoization: Range query caching for duplicate passwords with 100ms throttle delay to respect external API rate limits." },
      { type: "performance", text: "Zero-round-trip admin verification: Admin role evaluated directly from pre-resolved user payload, eliminating redundant database queries." },
      { type: "extension", text: "Extension background hygiene: Cleaned up extraneous console logging in service worker lock and initialization paths." },
    ],
  },
  {
    version: "v0.2.7",
    codename: "Tablet Command Canvas & Responsive Polish",
    date: "August 18, 2026",
    tagline: "Tablet Rail Navigation, Landscape Command Dashboard, Empty Folder Sync & Folder Edit Fixes",
    changes: [
      { type: "mobile", text: "Compact tablet navigation rail: Redesigned left sidebar into a sleek 72px vertically centered navigation dock with dedicated quick-lock action." },
      { type: "mobile", text: "Adaptive tablet vault layouts: Phone-like centered single column in portrait mode, and dual-pane Command Dashboard in landscape mode." },
      { type: "feature", text: "Tablet landscape dashboard: Top Vault Hub security stats banner, 2-column visual Favourites grid, and recent activity feed." },
      { type: "mobile", text: "Tablet unlock stability: Master Password card stays centered without jumping up when floating/split software keyboards open." },
      { type: "feature", text: "Empty folder synchronization: Automatically fetches and synchronizes empty user custom folders across web and mobile clients." },
      { type: "fix", text: "Fixed folder reassignment: Properly sets null when clearing folder association, enabling items to move out of folders seamlessly." },
    ],
  },
  {
    version: "v0.2.6",
    codename: "Better Autofill & Experience Polish",
    date: "August 17, 2026",
    tagline: "Better Autofill, Bottom Sheet Animations, Website Favicons & Card Pre-fill Fixes",
    changes: [
      { type: "mobile", text: "Better autofill: Redesigned quick search into a smooth native bottom sheet with slide animations and backdrop dismissal." },
      { type: "mobile", text: "Context-aware suggestions: Displays matching credentials for the active site/app with full vault search on query." },
      { type: "mobile", text: "Website favicons: Asynchronous icon loader with memory and disk caching across suggestions." },
      { type: "security", text: "Fixed autofill: Instant biometric prompt on locked autofill launch and native auto-lock parity." },
      { type: "fix", text: "Fixed autofill keyboard overlap: Dynamic window insets handling keeps the sheet and search bar fully visible above the keyboard." },
      { type: "fix", text: "Fixed card expiry pre-fill and auto-detect brand reset across web and mobile editors." },
    ],
  },
  {
    version: "v0.2.5",
    codename: "Mobile Refinement & Experience Polish",
    date: "August 16, 2026",
    tagline: "Live Storage Meter, Smooth 2FA Scanner, Android Icon Standards & Master Password Polish",
    changes: [
      { type: "security", text: "Streamlined mobile Google Sign-In with reliable browser handoff and secure token dispatch." },
      { type: "performance", text: "Added real-time storage usage tracking calculated directly from active attachments and vault data." },
      { type: "mobile", text: "Upgraded Android adaptive app icon to official safe-zone standards for crisp display across all launchers." },
      { type: "mobile", text: "Refined Master Password unlock screen with responsive keyboard layout and aligned fingerprint sensor." },
      { type: "mobile", text: "Polished 2FA camera QR scanner with a smooth, clean rounded scan overlay." },
      { type: "mobile", text: "Optimized 2FA login assignment modal with website favicons and smooth scrolling." },
      { type: "mobile", text: "Redesigned Settings and Account screens with segregated storage and profile cards." },
      { type: "feature", text: "Standardized circular action buttons across vault list and 2FA generator." },
    ],
  },
  {
    version: "v0.2.4",
    codename: "VaultR 2026 Edition",
    date: "August 16, 2026",
    tagline: "Universal Build Engine, Cross-Platform File Attachments & Scoped Storage Hardening",
    changes: [
      { type: "security", text: "Universal binary file encryption with non-extractable WebCrypto SubtleCrypto and Hermes @noble/ciphers AES-256-GCM fallback." },
      { type: "feature", text: "New Universal Information Hub: Public /about, /docs, /changelog, and authenticated /settings/about." },
      { type: "mobile", text: "Migrated Android scoped storage to copyAsync cache staging, resolving Android 14-16 content:// URI permission lockouts." },
      { type: "mobile", text: "Integrated expo-sharing for native Android/iOS file save/share sheet with decrypted files." },
      { type: "extension", text: "Upgraded popup UI with VaultR 2026 branding and direct resource deep-linking." },
      { type: "performance", text: "Stripped newline/whitespace formatting from base64 streams in React Native to prevent AES-GCM invalid tag exceptions." },
      { type: "fix", text: "Fixed UTF-8 text response corruption on binary file downloads across web and mobile clients." },
    ],
  },
  {
    version: "v0.2.3",
    codename: "Autofill & System Integration",
    date: "August 10, 2026",
    tagline: "Android Autofill Service, Samsung Keyboard Inline Suggestions & Quick Settings Tile",
    changes: [
      { type: "mobile", text: "Native Android AutofillService implementation with accessibility fallback and system credential suggestions." },
      { type: "mobile", text: "Added Android 13/14+ API 33 Presentations & Field.Builder for inline suggestions on Samsung Keyboard and Gboard." },
      { type: "mobile", text: "Implemented Quick Settings (QS) Tile for 1-tap live autofill overlay with foreground app detection." },
      { type: "mobile", text: "Designed minimal sleek autofill bottom sheet with 1-tap fill and 3-dot copy menu." },
      { type: "fix", text: "Isolated task affinity on autofill activities to prevent accidentally launching the main Vaultr app." },
      { type: "performance", text: "Optimized text injection timing for high-refresh-rate displays and secure password inputs." },
    ],
  },
  {
    version: "v0.2.2",
    codename: "Illustrations & Safe Sync",
    date: "August 04, 2026",
    tagline: "Contextual Illustration System, Camera QR 2FA Scanner & Safe Mobile Sync",
    changes: [
      { type: "feature", text: "Integrated contextual SVG hero illustrations across all empty states, dialogs, and error boundaries." },
      { type: "mobile", text: "Added camera QR code scanner (expo-camera) for instant mobile 2FA / TOTP credential setup." },
      { type: "mobile", text: "Implemented safe mobile sync with online-required writes and offline-resilient read caching." },
      { type: "feature", text: "Redesigned data import preview modal with batch duplicate detection and field mapping." },
      { type: "security", text: "Added master password verification animation with shake feedback on web and haptic feedback on mobile." },
      { type: "fix", text: "Resolved LAN origin resolution and session exchange issues for local development and self-hosted instances." },
    ],
  },
  {
    version: "v0.2.1",
    codename: "Folder Hierarchy & Session Revocation",
    date: "July 30, 2026",
    tagline: "Multi-Level Nested Folders, Device Session Revocation & Extension Packaging",
    changes: [
      { type: "feature", text: "Multi-level nested folder structure with recursive folder deletion dialogs and item disposition options." },
      { type: "security", text: "Strict device session revocation with backend cache bypass and instant token invalidation." },
      { type: "mobile", text: "Refined mobile navigation layout, safe area padding, and touch target scaling for edge-to-edge screens." },
      { type: "extension", text: "Added favorite toggles, quick action buttons, and automated zip packaging scripts for extension releases." },
      { type: "feature", text: "Minimal, card-free confirmation dialogs anchored with /public/illustrations/ and ambient glow." },
    ],
  },
  {
    version: "v0.2.0",
    codename: "Sync & Security Matrix",
    date: "July 28, 2026",
    tagline: "TOTP Authenticator Generator, Password Health Scanner & Custom Theme Engine",
    changes: [
      { type: "feature", text: "Built-in TOTP / 2FA code generator (HMAC-SHA1 RFC 6238) with real-time 30-second countdown rings." },
      { type: "security", text: "Password Health Scanner with k-Anonymity (HaveIBeenPwned 5-character SHA-1 range queries) ensuring no full hash leaves the client." },
      { type: "feature", text: "Comprehensive Theme Engine supporting 10+ dark/light palettes (Midnight, Emerald, Cyberpunk, Obsidian, OLED)." },
      { type: "extension", text: "Automatic credential detection on web forms with smart domain matching and autofill overlays." },
      { type: "performance", text: "Optimized client-side PBKDF2 derivation caching for snappy vault unlocks across browser tabs." },
    ],
  },
  {
    version: "v0.1.5",
    codename: "PostgreSQL & Better-Auth Migration",
    date: "July 15, 2026",
    tagline: "Architecture Overhaul: PostgreSQL, MinIO Storage, SMTP Dispatch & Admin Telemetry",
    changes: [
      { type: "security", text: "Complete architecture migration off Firebase to self-hosted PostgreSQL, Drizzle ORM, and Better-Auth." },
      { type: "feature", text: "MinIO / S3 compatible encrypted blob storage backend for custom attachments and user avatars." },
      { type: "feature", text: "SMTP email dispatch for email verification and 2FA OTP codes with magic byte verification." },
      { type: "security", text: "In-memory per-IP rate limiting middleware, Zod payload validation, and IP sanitization." },
      { type: "feature", text: "Admin panel with live sparkline telemetry graphs, database latency metrics, and storage stats." },
      { type: "fix", text: "Fixed Docker multi-platform builds for AMD64 and ARM64 architectures." },
    ],
  },
  {
    version: "v0.1.0",
    codename: "Zero-Knowledge Genesis",
    date: "June 10, 2026",
    tagline: "Foundational Zero-Knowledge Architecture & Self-Hosting Primitives",
    changes: [
      { type: "security", text: "Client-side AES-256-GCM encryption with 100,000 iterations PBKDF2-SHA-256 key derivation." },
      { type: "security", text: "Zero-knowledge identity separation: master password never transmitted or saved." },
      { type: "feature", text: "Self-hostable Docker Compose stack with PostgreSQL, Drizzle ORM, and automated migrations." },
      { type: "feature", text: "Custom fields support: Passwords, TOTP seeds, PINs, hidden notes, text values, and phone numbers." },
      { type: "feature", text: "Full import & export pipeline supporting Bitwarden, 1Password, CSV, and encrypted JSON backups." },
    ],
  },
];

const TYPE_CONFIG: Record<
  ChangeItem["type"],
  { label: string; icon: React.ReactNode; color: string }
> = {
  feature: {
    label: "Feature",
    icon: <Sparkles className="w-3.5 h-3.5" />,
    color: "text-blue-400 bg-blue-950/40 border-blue-900/50",
  },
  security: {
    label: "Security",
    icon: <Shield className="w-3.5 h-3.5" />,
    color: "text-emerald-400 bg-emerald-950/40 border-emerald-900/50",
  },
  performance: {
    label: "Performance",
    icon: <Zap className="w-3.5 h-3.5" />,
    color: "text-amber-400 bg-amber-950/40 border-amber-900/50",
  },
  mobile: {
    label: "Mobile",
    icon: <Smartphone className="w-3.5 h-3.5" />,
    color: "text-purple-400 bg-purple-950/40 border-purple-900/50",
  },
  extension: {
    label: "Extension",
    icon: <Puzzle className="w-3.5 h-3.5" />,
    color: "text-cyan-400 bg-cyan-950/40 border-cyan-900/50",
  },
  fix: {
    label: "Fix",
    icon: <Wrench className="w-3.5 h-3.5" />,
    color: "text-neutral-400 bg-neutral-900 border-neutral-800",
  },
};

export default function ChangelogPage() {
  const [filter, setFilter] = useState<string>("all");

  const filteredReleases = RELEASES.map((release) => {
    if (filter === "all") return release;
    return {
      ...release,
      changes: release.changes.filter((c) => c.type === filter),
    };
  }).filter((r) => r.changes.length > 0);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)]">
      {/* Sticky Top Navigation */}
      <nav className="sticky top-0 z-50 border-b border-[var(--border)] bg-[var(--bg)]/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2 text-neutral-500 hover:text-neutral-200 transition-colors text-[13px] font-medium"
          >
            <ChevronLeft className="w-4 h-4" /> Home
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/about"
              className="text-[12px] text-neutral-400 hover:text-neutral-200 transition-colors"
            >
              About
            </Link>
            <Link
              href="/docs"
              className="text-[12px] text-neutral-400 hover:text-neutral-200 transition-colors"
            >
              Docs
            </Link>
            <Link
              href="/vault"
              className="text-[12px] font-medium text-neutral-300 hover:text-white bg-neutral-800 hover:bg-neutral-700 px-3 py-1.5 rounded-lg border border-neutral-700 transition-colors"
            >
              Open Vault
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero Header */}
      <div className="border-b border-[var(--border)] bg-neutral-950">
        <div className="max-w-5xl mx-auto px-6 py-12 flex flex-col md:flex-row items-center justify-between gap-8">
          <div>
            <p className="text-[11px] font-mono text-neutral-500 uppercase tracking-widest mb-2">Updates & Releases</p>
            <h1 className="text-[32px] font-bold text-neutral-100 tracking-tight">Changelog & Release Notes</h1>
            <p className="text-[14px] text-neutral-500 mt-2 max-w-lg">
              Detailed breakdown of cryptographic enhancements, features, performance optimizations, and client updates across all versions of {VAULTR_EDITION}.
            </p>
          </div>
          <div className="hidden md:block w-36 h-36 shrink-0">
            <Image
              src="/illustrations/system-update_gekm.svg"
              alt="System Update"
              width={144}
              height={144}
              className="object-contain w-full h-full"
              style={{ opacity: 0.55 }}
            />
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="border-b border-[var(--border)] bg-neutral-950/50 sticky top-14 z-30 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-6 py-3 flex items-center gap-2 overflow-x-auto">
          <span className="text-[11px] font-medium text-neutral-500 mr-2 uppercase tracking-wider">Filter:</span>
          {[
            { id: "all", label: "All Updates" },
            { id: "feature", label: "Features" },
            { id: "security", label: "Security" },
            { id: "mobile", label: "Mobile" },
            { id: "extension", label: "Extension" },
            { id: "performance", label: "Performance" },
            { id: "fix", label: "Fixes" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1 rounded-lg text-[12px] font-medium transition-colors cursor-pointer shrink-0 ${
                filter === tab.id
                  ? "bg-neutral-800 text-neutral-100 border border-neutral-700"
                  : "text-neutral-500 hover:text-neutral-300 hover:bg-neutral-900 border border-transparent"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Release Timeline */}
      <div className="max-w-5xl mx-auto px-6 py-12">
        <div className="space-y-12 relative before:absolute before:top-7 before:bottom-7 before:left-3.5 before:w-px before:bg-neutral-800">
          {filteredReleases.map((release) => (
            <div key={release.version} className="relative pl-10 space-y-4">
              {/* Timeline Dot */}
              <div
                className={`absolute left-3.5 top-7 w-3.5 h-3.5 rounded-full border-2 border-neutral-950 -translate-x-1/2 flex items-center justify-center ${
                  release.isLatest
                    ? "bg-emerald-400 ring-4 ring-emerald-500/20 shadow-[0_0_12px_rgba(52,211,153,0.4)]"
                    : "bg-neutral-700"
                }`}
              >
                {release.isLatest && <span className="w-1 h-1 rounded-full bg-neutral-950" />}
              </div>

              {/* Release Header Card */}
              <div className="p-6 rounded-2xl border border-neutral-800 bg-neutral-950 space-y-4 shadow-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-900 pb-4">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="text-[18px] font-bold text-neutral-100 font-mono">{release.version}</span>
                    <span className="text-[13px] font-medium text-neutral-300 px-2.5 py-0.5 rounded-md bg-neutral-900 border border-neutral-800">
                      {release.codename}
                    </span>
                    {release.isLatest && (
                      <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-950/40 border border-emerald-900/60 uppercase tracking-widest px-2 py-0.5 rounded-full">
                        Latest Release
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[12px] text-neutral-500 font-medium">
                    <Calendar className="w-3.5 h-3.5" />
                    {release.date}
                  </div>
                </div>

                <p className="text-[14px] text-neutral-400 font-medium">{release.tagline}</p>

                {/* Changes List */}
                <ul className="space-y-2.5 pt-2">
                  {release.changes.map((change, idx) => {
                    const meta = TYPE_CONFIG[change.type];
                    return (
                      <li key={idx} className="flex items-start gap-3 text-[13px] text-neutral-300">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider shrink-0 mt-0.5 border ${meta.color}`}
                        >
                          {meta.icon}
                          {meta.label}
                        </span>
                        <span className="leading-relaxed text-neutral-400">{change.text}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
