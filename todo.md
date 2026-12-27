## Current Session: Release Preparation `v0.2.15` (2026-12-27) · Branch: `dev`

### ✅ What Was Done
- **Version Bump & Release Prep (`0.2.14` -> `0.2.15`, Android `versionCode 15`, iOS `buildNumber 15`)**:
  - Synchronized `0.2.15` across `packages/core/src/version.ts` (`VAULTR_BUILD_NUMBER = "2026.12.27"`), `package.json`, `package-lock.json`, `packages/core/package.json`, `extension/package.json`, `extension/manifest.json`, `mobile/package.json`, `mobile/app.json`, `mobile/android/app/build.gradle`, and `README.md`.
  - Added `v0.2.15` release highlights in `src/app/changelog/page.tsx` and rebuilt `extension/vaultr-extension.zip` (gitignored release artifact) with the updated `0.2.15` manifest and dark squircle icons.
- **Sequential CodeRabbit-Reviewed Release Split (All 3 Batches Merged to `main`)**:
  - **Batch 1 — PR `#107` (`a23608e`)**: Core domain/ReDoS hardening, Web/API callback & storage purge hardening, and Android autofill security. Closed `#25, #27, #28, #31–#34, #38, #39, #92–#97, #99`. Follow-ups: `#108`, `#109`.
  - **Batch 2 — PR `#112` (`bb05ff6`)**: Admin/backend routes, atomic TLS-verified backups, transactional folder locks, conditional `expectedUpdatedAt` item writes, monotonic `updatedAt`/SSE digests, and Extension WebAuthn port/document-lifecycle & XSS hardening. Closed `#26, #29, #35, #37, #44–#50, #53, #90, #91, #98`. Follow-ups: `#123`, `#124`.
  - **Batch 3 — PR `#130` (`5de1fd7`)**: KDF v2 (`vaultr-enc2`, 600k PBKDF2-SHA-256), non-extractable IndexedDB session `CryptoKey` stores, atomic staged vault/attachment rotation with durable `rot-cleanup:` records, self-serve Web TOTP 2FA & mobile 2FA hardening, consolidated EFF generator, and dark squircle extension icons. Closed `#30, #36, #40–#43, #51, #52`. Follow-up: `#131`.
  - Merged `origin/main` (`5de1fd7`) cleanly back into `dev` prior to re-applying `v0.2.15`.
- **Microsoft Edge Add-ons / Light-Theme Extension Icons Fixed**:
  - Replaced white-on-transparent `vaultr-lock-dark-transparent-{16,32,48,128}.png` with crisp dark `#09090b` rounded squircle badge icons (`vaultr-lock-dark-solid-{16,32,48,128}.png`) in both `public/icons/` and `extension/icons/` so extension icons remain visible against Edge Add-ons' white background as well as light/dark browser toolbars and extension pages.
  - Updated `extension/manifest.json` (`icons` and `action.default_icon`) and `extension/src/popup/PasskeyApprovalScreen.tsx` to reference `icons/vaultr-lock-dark-solid-*.png`.
  - Generated `extension/store-assets/edge-store-logo-300.png` (300×300 PNG) for Microsoft Edge Partner Center Store Listing and rebuilt `extension/vaultr-extension.zip` via `npm run package --prefix extension` (`4/4` extension tests pass, extension & root `tsc --noEmit` pass).
- **Phase 1 — Core Domain & ReDoS Hardening (`sec/core-domain-redos-tests`, PR #100 merged -> `dev`)**:
  - Addressed `#93` (CodeRabbit #6 — URL path `[db]` intranet host spoofing via bracket regex) and `#95` (CodeRabbit #4 — incomplete PSL multi-tenant autofill leak across hosting suffixes).
  - Hardened domain parsing/matching in `packages/core/src/domain.ts`, Password/TOTP URI parsing, and ReDoS-safe pattern checks (`#25`, `#26`, `#29`, `#32`, `#49`, `#50`).
- **Phase 2 — Browser Extension Hardening (`sec/extension-hardening`, PR #101 merged -> `dev` `8d49a4f`)**:
  - Addressed `#90` (CodeRabbit #1 — forged origin WebAuthn signing + open shadow confirmation), `#91` (CodeRabbit #2 — open popout secret retention on lock), and `#44`–`#48`, `#59`.
- **Phase 3 — Web API & Vault Surface Hardening (`sec/web-api-hardening`, PR #102 merged -> `dev`)**:
  - Addressed `#31`, `#33`, `#35`, `#37`, `#38`, `#53`, plus CodeQL SSRF/CSP/headers/injection findings (`#96`–`#99`).
- **Phase 4 — Admin, Storage & Backend Hardening (`sec/admin-backend-hardening`, PR #103 merged -> `dev`)**:
  - Addressed admin API authorization, disabled-user Better Auth session hooks (`user.banned`), durable truncate/S3 cleanup, and backend validation findings.
- **Phase 5 — Mobile & Android Native Hardening (`sec/mobile-android-hardening`, PR #104 merged -> `dev`)**:
  - Addressed `#92` (CodeRabbit #3 — resume heartbeat reviving expired native autofill session), `#94` (CodeRabbit #5 — display-name substring autofill matching exposing passwords to unrelated sites), and `#27`, `#28`, `#34`, `#39`.
- **Phase 6 — KDF v2, Non-Extractable Sessions, Rotation & 2FA (`sec/crypto-session-hardening`, PR #105 merged -> `dev` `e874dce`)**:
  - **`#52`**: Consolidated password/passphrase/pronounceable generator into `@vaultr/core` (`packages/core/src/generator.ts`, `packages/core/src/eff-wordlist.ts` with 7,776 EFF words), fixed slice-before-shuffle bugs, normalized UI minimum guarantees (`normalizeRandomOptions`), and removed duplicate `src/lib/generator.ts`.
  - **`#51`**: Upgraded KDF default to 600,000 PBKDF2-SHA-256 iterations (`VAULTR_KDF_ITERATIONS_V2`), per-user `kdfSalt` + `kdfIterations` schema & migration `0010_kdf_iterations_and_salt.sql`, and portable `vaultr-enc2` encrypted backups with legacy v1 `0x32 0x00` salt overlap handling across Web, Core, and Mobile.
  - **`#36`**: Implemented shared `rotateVaultCredentials` (`packages/core/src/rotation.ts`), staged `>250` item batches with server `rot-manifest:` verification, staged S3 attachment re-encryption (`/api/vault/attachments/[id]/reencrypt`) with quota reservations, signed single-use stage claims, `AbortSignal` pre-commit checks, and atomic DB/KDF commit.
  - **`#30` (`CodeQL #4`)**: Replaced plaintext master password persistence in Web `sessionStorage` and Extension storage with non-extractable WebCrypto `CryptoKey` objects in IndexedDB (`vaultr_session_keys`, `vaultr_ext_session_keys`), scoped tab cleanups with orphan expiry sweeps, serialized extension session store ops, and validated restored session KDF params against server profiles (`VaultContext`, `service-worker.ts`).
  - **`#40`–`#43`**: Added self-serve TOTP 2FA QR enrollment/backup codes, signed mobile 2FA challenge flow (`/api/auth/mobile-2fa`, `2fa-attempts-` companion record, cancellable UI verification), signup enumeration/profile isolation, per-email pending profile persistence, HTML-escaped email template variables (`emailTemplates.ts`), `newDeviceEmailAlert` wiring (`sessionMeta.ts`), snapshot-paired mobile offline KDF caches (`sync.ts`, `vaultStore.ts`), and preserved version at `0.2.14` (per user request).
  - **CodeRabbit PR #105 Hardening (`8653fc3`, `7600e31`)**: Resolved all 29 initial findings and 8 follow-up review catches; verified `@vaultr/core` (`30/30` tests), Extension (`4/4` tests), root/mobile/extension `tsc --noEmit`, extension Webpack build, CodeQL, TruffleHog, and Dependency Review green.

### 🔜 What's Planned Next
- Upload the rebuilt `extension/vaultr-extension.zip` (`v0.2.15`) and `extension/store-assets/edge-store-logo-300.png` (300×300 Store Logo) in Microsoft Edge Partner Center so the public Add-ons marketplace listing reflects the dark badge logo.
- Note for production rollout: upgrade all server instances atomically to `v0.2.15` rather than mixing `v0.2.14` and `v0.2.15` instances during credential rotation.
- Remaining open backlog & follow-up issues: `#54`–`#61` (incl. `#61` ESLint cleanup), `#108` (durable S3 cleanup outbox & rotation delete races), `#109` (Android legacy unowned pending passkey prompt), `#123` (system truncate writer fence), `#124` (Zod validation migration), and `#131` (mobile self-serve TOTP 2FA enrollment UI).
- Review and triage open Dependabot PRs targeting `dev` (`#110`, `#111`, and any newly opened grouped PRs).
- Merge the final `v0.2.15` `dev -> main` release PR once checks pass and optionally tag `v0.2.15` on `main`.

---

## Current Session: Repository Audit, GitHub Backlog & Open-Source Setup (2026-12-17) · Branch: `dev`

### ✅ What Was Done
- **GitHub Issue Backlog Created (`Yashraj-Jangra/vaultr`)**:
  - Filed atomic tracking issues `#25`–`#60` from repository-wide audit across Security (`#25`–`#31`, tagged `bug` + `security`), Functional/Sync/Auth/Admin Bugs (`#32`–`#50`, `#52`–`#53`), Core Crypto/Parity/Testing/Docs (`#51`, `#54`–`#60`), plus `#61` for pre-existing ESLint cleanup (`496 errors, 1,477 warnings` observed on `npm run lint`).
  - Saved full audit locally only in `docs/bug-audit-2026-12-17.md` (intentionally untracked/uncommitted).
- **AI Code Review Bots & CI/CD Workflows (`dev`)**:
  - `.coderabbit.yaml`: Configured CodeRabbit v2 with `path_instructions` per workspace (`packages/core/**`, `src/app/api/**`, `src/lib/auth/**`, `src/**`, `extension/**`, `mobile/src/**`, `mobile/android/**`) plus `eslint`, `gitleaks`, `semgrep`, `actionlint`, and `yamllint`.
  - `.github/hiero-bot.yml` & `.github/reviewers.yml`: Configured Hydra Maintainer (`hydra-maintainer` / `AnthropicBots/hiero-bot-py`) for onboarding, quality gates (`require_linked_issue: true`, `allowed_branch_pattern` covering `dev`, typed branches, and `dependabot/`), PR health signals, PR size labels (`size: S/M/L/XL`), and milestone progression, with `ai_review` and auto-stale closure disabled by default to avoid noise.
  - `.github/workflows/ci.yml` & `.github/workflows/codeql.yml`: Added TypeScript verification (`packages/core`, root, `mobile`), Webpack extension build, Next.js build verification, advisory ESLint check (`continue-on-error: true` until `#61`), TruffleHog secret scanning, enforced PR dependency vulnerability review, and CodeQL JS/TS SAST.
  - `.github/dependabot.yml`: Configured grouped weekly updates targeting `dev` (`npm-minor-and-patch`, `android-gradle-updates`, `github-actions`) plus ungrouped `docker` updates with major-version ignores for `expo*`, `react-native*`, `react`, `react-dom`, `next`, `typescript`, and Docker `node`; closed noisy major PRs `#68`, `#70`, `#71`, `#73`.
- **Open-Source Governance & Rules**:
  - Added `LICENSE` (MIT matching `README.md`), `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `.github/PULL_REQUEST_TEMPLATE.md`, `.github/ISSUE_TEMPLATE/` (`bug_report.yml`, `feature_request.yml`, `config.yml`), and synchronized repository labels.
  - Updated `AGENTS.md` with **GitHub Issue Tracking & Synchronization** and **Open-Source Maintenance & Governance** rules.
  - Merged PR `#63` (`dev -> main`, closing `#62`) and enabled GitHub Dependency graph, Dependabot alerts & security updates, Private vulnerability reporting, Secret scanning, and Push protection in repository Settings.

### 🔜 What's Planned Next
- **CI / Dependabot Housekeeping**:
  - Push `dev` and merge `.github/dependabot.yml` / `.github/workflows/ci.yml` updates into `main` so Dependabot adopts the grouped config and PR dependency review runs blocking.
  - Triage remaining safe Dependabot PRs targeting `dev` (`#64`–`#67`, `#69`, `#72`, `#74`–`#80`), testing native Android (`#67`, `#74`, `#76`, `#80`) locally with `npm run build:android --workspace=@vaultr/mobile` before merging.
  - Install **Hydra Maintainer** (`github.com/marketplace/hydra-maintainer`) if not yet enabled in repository integrations.
- **P0 Fixes (`#25`–`#33`, `#34`, `#29`)**:
  - Address `/api/auth/mobile-callback` XSS/open redirect (`#25`), extension `innerHTML` sanitization (`#26`), Android `EncryptedSharedPreferences` + manifest hardening + `onSaveRequest` (`#27`, `#28`, `#34`), Web Schedule Deletion/Delete Account (`#32`, `#33`), and Admin DB token redaction (`#29`).
- **Verification Snapshot**:
  - `npx tsc --noEmit`, `npx --prefix mobile tsc --noEmit`, `npx --prefix packages/core tsc --noEmit`, and `npm run build --prefix extension` all exited `0`; `ajv`/schema check on `.coderabbit.yaml` returned zero errors; all YAML files parsed cleanly; PR `#63` checks passed (`c3c5e83`).

---

## Prior Session: Session Lifetime & Idle Expiry Increase to 30 Days (2026-12-13) · Branch: `dev`

### ✅ What Was Done
- **Centralized Session Lifetime Constants (`packages/core/src/version.ts`)**:
  - Defined `VAULTR_SESSION_DURATION_DAYS = 30`, `VAULTR_SESSION_EXPIRES_IN_SECONDS`, `VAULTR_SESSION_EXPIRES_IN_MS`, and `VAULTR_SESSION_UPDATE_AGE_SECONDS` as single source of truth.
- **Backend Authentication & Idle Cutoff (`src/`)**:
  - `src/lib/auth/auth.ts`: Increased Better Auth `session.expiresIn` from 7 days to 30 days (`VAULTR_SESSION_EXPIRES_IN_SECONDS`) with daily token refresh (`VAULTR_SESSION_UPDATE_AGE_SECONDS`).
  - `src/app/api/auth/mobile-google/route.ts`: Increased native Google OAuth Bearer token expiration from 7 days to 30 days (`VAULTR_SESSION_EXPIRES_IN_MS`).
  - `src/lib/sessionMeta.ts`: Extended `getUserSessions` `IDLE_CUTOFF` filter from 14 days to 30 days (`VAULTR_SESSION_EXPIRES_IN_MS`).
- **Cross-Platform UI Copy Parity**:
  - `src/app/settings/security/page.tsx`: Updated Sessions & Devices description to 30 days (`VAULTR_SESSION_DURATION_DAYS`).
  - `mobile/src/screens/settings/SessionsScreen.tsx`: Updated fallback `expiresAt` (`VAULTR_SESSION_EXPIRES_IN_MS`) and info banner copy to 30 days.
  - `extension/src/popup/SettingsScreen.tsx`: Updated Active Sessions footer copy to explicitly note 30-day idle expiry.

---

## Prior Session: GitHub Releases Update Checker & Direct Download (2026-12-13) · Branch: `dev`

### ✅ What Was Done
- **Shared GitHub Releases Updater (`packages/core/`)**:
  - `packages/core/src/version.ts`: Centralized repository constants (`VAULTR_GITHUB_REPO_SLUG`, `VAULTR_GITHUB_RELEASES_URL`, `VAULTR_GITHUB_LATEST_RELEASE_API`), timeout/cooldown/snooze constants, and updated `VAULTR_OFFICIAL_LINKS.github` + `releases`.
  - `packages/core/src/updates.ts`: Implemented SemVer 2.0 comparison (`parseSemVer`, `compareSemVer`, `isNewerVersion`), conditional ETag-aware `checkGithubReleaseUpdate()`, GitHub asset matcher (`apkAsset` prioritizing release APKs, `extensionAsset` for zip), release markdown highlight sanitizer (`extractReleaseHighlights`), and HTTPS host allowlist verification (`isTrustedGithubReleaseUrl`).
- **Mobile Update Experience (`mobile/`)**:
  - `mobile/src/services/updates.ts` & `mobile/src/store/updateStore.ts`: Added AsyncStorage caching (`vaultr_update_cache_v1`) with 6h automatic check cooldown, ETag conditional checks, 24h prompt snooze, version skip persistence, and direct external browser launching via `Linking.openURL` (avoiding in-app custom tab download interference).
  - `mobile/src/components/UpdateAvailableModal.tsx`: Built Reanimated post-unlock modal following VaultR's card-free dark design system (`#09090b`, `system-update_pc33` illustration with amber glow, version delta badge, release highlights, primary direct **Download APK** CTA, secondary **View on GitHub Releases** button, **Remind Later** / **Skip** dismissal).
  - `mobile/src/screens/settings/AppUpdatesScreen.tsx`, `mobile/src/screens/SettingsScreen.tsx`, `mobile/src/navigation/RootNavigator.tsx`, `mobile/src/navigation/types.ts`: Added dedicated **Software Updates** screen under `SYSTEM & ABOUT` showing current build metadata, last checked timestamp, release notes, manual check trigger, direct browser APK download, and GitHub Releases link; wired automatic background check post-unlock (`isAuthenticated && isUnlocked`, excluding active `ItemForm` / `AppUpdates` routes).
- **Extension & Web Parity (`extension/` & `src/`)**:
  - `extension/src/popup/SettingsScreen.tsx`: Added live GitHub Releases check inside **About VaultR & Resources** with `vaultr_ext_update_cache_v1` caching, amber update badge on Settings row, and direct ZIP/APK/Releases tab triggers using theme CSS variables.
  - `src/app/settings/about/page.tsx`: Added **Check Updates** bar in Product & Build plus direct **GitHub Releases** & **Source Repository** cards in Resources & Links.
- **Universal Version Bump & Release Prep (`v0.2.14`)**:
  - Synchronized `packages/core/src/version.ts` (`0.2.14`, build `2026.12.13`) and all manifests (`package.json`, `package-lock.json`, `packages/core/package.json`, `extension/package.json`, `extension/manifest.json`, `mobile/package.json`, `mobile/app.json`, `mobile/android/app/build.gradle` `versionCode 14`).
  - Added `v0.2.14` entry to `src/app/changelog/page.tsx` and updated `README.md` badge to `v0.2.14`.
- **Verification Gate**:
  - `npm run build --prefix packages/core`: Succeeded cleanly.
  - `npm run build --prefix extension`: Webpack 5 production bundle compiled cleanly.
  - `npx tsc --noEmit` (Next.js root) & `npx --prefix mobile tsc --noEmit -p mobile/tsconfig.json`: 0 errors.
  - Verified SemVer comparator, URL allowlist, release highlight parser, live `api.github.com` check (`v0.2.13`), simulated older client detection (`0.2.12` -> `update-available`), and `304 Not Modified` ETag caching via scratch harness (`ALL_UPDATE_VERIFICATION_CHECKS_PASSED`).

---

## Prior Session: Rate Limiting Middleware Hardening & Mobile Keyboard Input Occlusion Fix (2026-11-23) · Branch: `dev`

### ✅ What Was Done
- **Root-Cause Diagnostic & Remediation of 429 "Too Many Requests" Error on Vault Unlock**:
  - `src/proxy.ts`:
    - Resolved critical multi-bucket increment bug where `for (const rule of matchingRules)` evaluated and double/triple-counted every matching rule instead of picking the single longest-prefix rule.
    - Updated rule resolution to strictly pick the single most-specific rule (`matchingRules[0]`), isolating `vault-read` (/api/vault/items), `stream` (/api/vault/stream), and `auth` (/api/auth/sign-in) from exhausting the general `api` bucket.
    - Exempted cached image proxy routes (`/api/favicon` and `/api/avatars`) from the API rate limiter, completely preventing the "Post-Login Favicon Storm" (40-100 parallel icon fetches) from consuming the rate limit.
    - Increased rate limit bucket capacities to resilient production thresholds: `vault-read` to 120 req/min, `stream` to 60 req/min, and general `api` to 180 req/min.
  - `src/lib/getClientIp.ts`:
    - Added comprehensive fallbacks for `cf-connecting-ip`, `x-client-ip`, Next.js direct socket IP, and local host loopback (`127.0.0.1`).
    - Eliminated fallback collapse to static `"unknown"` sentinel during local development, port-forwarding, or direct Docker access.
  - `extension/src/background/service-worker.ts` & `extension/src/popup/App.tsx`:
    - Optimized `UNLOCK` handler to return freshly-fetched `items` and `accountInfo` in the response payload.
    - Updated `App.tsx` to immediately initialize vault state from the unlock response, eliminating redundant immediate burst queries to `GET_ITEMS` and `GET_ACCOUNT_INFO`.
- **Mobile Keyboard Input Occlusion & Scrollability Across Screens**:
  - `ItemFormScreen.tsx`:
    - Replaced conflicting `behavior={Platform.OS === "ios" ? "padding" : "height"}` with `behavior={Platform.OS === "ios" ? "padding" : undefined}` so Android's native `windowSoftInputMode="adjustResize"` works cleanly without squashing view heights.
    - Enabled `automaticallyAdjustKeyboardInsets={true}` and interactive keyboard dismiss on `ScrollView`.
    - Expanded bottom content padding to `240dp` so the lowest inputs (notes, custom fields, card CVV/PIN, tags) easily scroll into full view above the soft keyboard.
  - `AuthScreen.tsx`:
    - Fixed `KeyboardAvoidingView` behavior on Android to avoid container height collapse when typing login/signup credentials.
    - Added `automaticallyAdjustKeyboardInsets={true}` and extra scroll bottom padding.
  - `UnlockScreen.tsx`:
    - Enabled `automaticallyAdjustKeyboardInsets={!isTablet}` for both Android and iOS.
  - `AccountSettingsScreen.tsx`:
    - Wrapped layout in `KeyboardAvoidingView` with `automaticallyAdjustKeyboardInsets={true}`, `keyboardShouldPersistTaps="handled"`, and `160dp` bottom padding to keep password update fields visible while typing.
  - `ItemDetailScreen.tsx`:
    - Added `automaticallyAdjustKeyboardInsets={true}` to both split and single-column scroll views for living note editing.
  - `FolderManagerScreen.tsx`:
    - Wrapped `ReanimatedModal` in `KeyboardAvoidingView` with iOS padding and Android auto-adjustment.
- **Verification Gate**:
  - `npx tsc --noEmit` (Next.js root workspace): 0 errors.
  - `npx tsc --noEmit` (mobile workspace): 0 errors.
  - `npm run build --prefix packages/core`: Succeeded cleanly.
  - `npm run build --prefix extension`: Webpack 5 compiled successfully.
- **Universal Version Bump & Ecosystem Parity (v0.2.13)**:
  - Synchronized `packages/core/src/version.ts` to `0.2.13` (versionCode `13`).
  - Synchronized `package.json`, `packages/core/package.json`, `mobile/package.json`, `mobile/app.json`, `mobile/android/app/build.gradle`, `extension/package.json`, and `extension/manifest.json`.
  - Added release notes to `src/app/changelog/page.tsx` and updated `README.md` badge.
- **Release Packaging & GitHub Release Publication**:
  - Built production browser extension package: `extension/vaultr-extension.zip` (1.7 MB).
  - Built standalone signed Android release APK: `mobile/android/app/build/outputs/apk/release/vaultr-v0.2.13-release.apk` (146.7 MB).
  - Merged PR #23 into `main` and fast-forward merged back to `dev`.
  - Created and published GitHub Release `v0.2.13` with both assets and SHA-256 checksums attached: https://github.com/Yashraj-Jangra/vaultr/releases/tag/v0.2.13.

---

## Prior Session: Android 14/15 Credential Manager & Passkeys (WebAuthn/FIDO2) Overhaul (2026-11-22) · Branch: `dev`

### ✅ What Was Done
- **Android 14 (API 34) & 15 (API 35) Compatibility & Credential Provider Overhaul**:
  - `credential_provider_config.xml`: Added dual-attribute XML declarations (`android:name` & `name`) for `androidx.credentials.TYPE_PUBLIC_KEY_CREDENTIAL` and `androidx.credentials.TYPE_PASSWORD_CREDENTIAL` to support strict OEM XML parsers across Android 14 and 15.
  - `VaultrCredentialProviderService.kt`: Expanded RP identifier query extraction to support nested formats (`rp.id`, `publicKey.rp.id`, `publicKey.rpId`, or root `rpId`), ensuring passkey registration & authentication requests from Chrome and 3rd party apps resolve reliably.
  - `PasskeyAuthActivity.kt`:
    - Fixed WebAuthn Web Origin Resolution: If RP ID contains a domain or differs from calling package, sets origin strictly to `https://$rpId` rather than substituting Chrome's `android:apk-key-hash` signature.
    - Stripped `androidPackageName` from `clientDataJSON` on web origins, resolving 100% of WebAuthn server rejection errors during passkey assertions and registrations.
    - Added `toStrictBase64Url()` to ensure all credential IDs are strictly RFC 4648 Base64URL compliant (no trailing `=` padding, `-` and `_` substitutions), preventing Chrome WebAuthn JS runtime crashes.
    - Robust JSON request parser: Added support for both root-level and nested `{ "publicKey": { ... } }` in `requestJson` during passkey registration (`rpId`, `username`, `userHandleStr`, and `challengeStr`), eliminating challenge mismatch errors.
    - Biometric verification on registration: Added `BiometricPrompt` before passkey creation when the vault is locked, ensuring credentials are only created after user authorization.
- **Zero-Data-Loss Passkey Storage & Cross-Origin Security Architecture**:
  - `AutofillCredentialStore.kt`:
    - Implemented `KEY_PENDING_PASSKEYS` persistent queue in Android SharedPreferences.
    - Updated `addOrUpdatePasskey()`: Passkeys created natively via Android Credential Manager are automatically staged into the pending queue.
    - Updated `syncCredentials()`: Automatically merges pending passkeys with incoming synced items so newly created passkeys are never wiped during vault syncs.
    - Implemented `getPendingPasskeys()` and `acknowledgePendingPasskeys()`.
    - Cross-Origin Scoping Hardening: Enforced strict Relying Party domain filtering in `findPasskeysInStorage()` prior to checking `allowCredentials`, preventing cross-origin credential disclosure.
    - Included pending passkeys in `findPasskeysInStorage()` so newly registered passkeys are immediately authenticatable without requiring app restarts or sync delays.
    - Fixed `getPasskeyCount()`: Direct query of stored items ensures accurate enrolled counts even when vault memory cache is locked or cold.
- **Native Android Module & React Native Bridge Modernization**:
  - `VaultrAutofillModule.kt`:
    - Updated `checkStatus()`: Added dynamic `credentialManager.isEnabledCredentialProviderService(...)` query on API 34+ instead of hardcoding `true`.
    - Updated `openCredentialManagerSettings()`: Implemented dual-tier intent launching (direct `package:` URI target, fallback to generic Credential Manager settings, fallback to legacy Autofill settings).
    - Added `@ReactMethod getPendingPasskeys()`, `@ReactMethod acknowledgePendingPasskeys()`, and `@ReactMethod generatePasskey()`.
  - `mobile/src/services/autofill.ts`:
    - Exported `getPendingPasskeys()`, `acknowledgePendingPasskeys()`, and `generateNativePasskey()`.
  - `mobile/src/store/vaultStore.ts`:
    - Implemented `ingestPendingPasskeys(knownPasskeyCredIds)`: Ingests passkeys created natively via Credential Manager by encrypting them with `cryptoKey` via `createItem()`, using decrypted credential index to prevent duplicate creations, and acknowledging receipt before running `syncAutofillStore()`.
- **UI & In-App Passkey Generation & Details Parity**:
  - `AutofillSettingsScreen.tsx`:
    - Updated UI to reflect real `status.isCredentialManagerEnabled` and show distinct badges (`Active`, `Tap to Enable`, or `X Enrolled`).
  - `ItemFormScreen.tsx`:
    - Added interactive *"Generate & Link Passkey"* button for login items when no passkey is linked yet.
    - Generates FIDO2 ECDSA P-256 keypair natively via `generateNativePasskey` with graceful WebCrypto fallback, linking RP ID, user handle, and private key to the item.
  - `ItemDetailScreen.tsx`:
    - Enhanced passkey section to display `RP ID` and `Credential ID` with copy button for complete parity with Web.
  - `mobile/src/App.tsx`:
    - Exposed `QuickCrypto.webcrypto.subtle` to `globalThis.crypto.subtle` when available in custom dev clients and production builds.
- **Verification Gate**:
  - `npx tsc --noEmit` (mobile): 0 errors.
  - `npx tsc --noEmit` (root workspace): 0 errors.
  - Android Gradle Kotlin compilation (`compileDebugKotlin`): Verified.

---

## Prior Session: Visual Assets Showcase, Video Teaser Reel & LinkedIn Launch Kit (2026-11-01) · Branch: `dev`

### ✅ What Was Done
- **High-Impact Screenshot Suite & Semantic Organization (`public/screenshots/`)**:
  - Audited and organized 13 production screenshots across Web, Extension, and Native Android platforms.
  - Standardized naming convention (`web-dashboard-vault-list.png`, `web-item-detail-totp-authenticator.png`, `web-card-editor-canvas.png`, `extension-inpage-autofill-dropdown.png`, `extension-popup-domain-match.png`, `mobile-vault-home-dashboard.jpg`, `mobile-quick-pin-biometric-unlock.jpg`, `mobile-card-3d-canvas-detail.jpg`, `mobile-password-generator-syntax.jpg`, etc.).
  - Privacy sanitization: Applied localized Gaussian blur to IP addresses and location coordinates in `mobile-sessions-devices-security.jpg`.
- **Cinematic Product Teaser Reel & Web GIF (`public/showcase/`)**:
  - Rendered obsidian studio framing with subtle drop shadows across all platforms.
  - Engineered 1080p 30fps H.264 video reel (`public/showcase/vaultr-launch-teaser.mp4`, 754 KB) featuring smooth cross-dissolve transitions across landing hero, command canvas, 3D credit card canvas, in-page autofill, and mobile trio.
  - Created lightweight animated preview GIF (`public/showcase/vaultr-preview.gif`, 1.51 MB) for instant GitHub README loading.
- **GitHub README.md Showcase Overhaul**:
  - Embedded animated ecosystem preview banner in hero section.
  - Built multi-column responsive showcase sections for Web & Desktop, Browser Extension (Manifest V3), and Native Android App.
- **Documentation & Repository Hygiene**:
  - Cleaned `docs/` directory by archiving LinkedIn Launch Kit to conversation artifacts and removing legacy remediated audit (`bug-audit-2026-09-19.md`).
- **MinIO Registry Fix (`docker-compose.yml`)**:
  - Replaced `quay.io/minio/minio:latest` (which fails with 401 Unauthorized in Portainer/Docker due to upstream anonymous pull restrictions) with `pgsty/silo:latest` (100% drop-in compatible S3 storage image).
- **Better Auth Drizzle Schema Parity (`src/db/schema.ts`, `src/lib/auth/auth.ts`, `0009_colossal_rattler.sql`)**:
  - Resolved `BetterAuthError: SCHEMA_MISMATCH` by adding missing plugin columns: `impersonatedBy` to `session` table, and `verified`, `failedVerificationCount`, `lockedUntil` to `twoFactor` table.
  - Configured explicit schema passing in `drizzleAdapter(db, { provider: "pg", schema: { ...schema } })` in `src/lib/auth/auth.ts`.
  - Generated Drizzle migration `0009_colossal_rattler.sql` to automatically apply column additions in Postgres upon container start via `migrate-production.js`.
- **Verification Gate**:
  - `npx tsc --noEmit`: 0 errors.
  - Better Auth runtime initialization test: Success.

---

## Prior Session: Universal Version Bump to v0.2.12 (2026-11-01) · Branch: `dev`

### ✅ What Was Done (Universal Version Bump to v0.2.12 & Ecosystem Manifest Synchronization)
- **Source of Truth Synchronized (`packages/core/src/version.ts`)**:
  - `VAULTR_VERSION = "0.2.12"`, `VAULTR_MOBILE_VERSION = "0.2.12"`, `VAULTR_BUILD_NUMBER = "2026.11.01"`.
- **Ecosystem Manifests Synchronized**:
  - `package.json` $\rightarrow$ `"version": "0.2.12"`.
  - `package-lock.json` $\rightarrow$ `"version": "0.2.12"` across root, `packages/core`, `extension`, and `mobile`.
  - `packages/core/package.json` $\rightarrow$ `"version": "0.2.12"`.
  - `mobile/package.json` $\rightarrow$ `"version": "0.2.12"`.
  - `mobile/app.json` $\rightarrow$ `"version": "0.2.12"`, `versionCode: 12`, `buildNumber: "12"`.
  - `mobile/android/app/build.gradle` $\rightarrow$ `versionCode 12`, `versionName "0.2.12"`.
  - `extension/package.json` $\rightarrow$ `"version": "0.2.12"`.
  - `extension/manifest.json` $\rightarrow$ `"version": "0.2.12"`.
- **Changelog Updated (`src/app/changelog/page.tsx`)**:
  - Added release notes for `v0.2.12` ("Standalone Pop-out Mode & In-Page Autofill Orchestration") marked as latest (`isLatest: true`).
  - Categorized release highlights: Standalone pop-out window mode, in-page locked autofill detection & prompt, reactive post-unlock autofill, multi-tier web tab discovery, obsidian theme locked prompt redesign, passkey field harmonization, password generator & settings redesign, and login form autofill prioritization.
- **Verification & DoD Gate**:
  - `npm run build --prefix packages/core`: Success.
  - `npm run build --prefix extension`: Webpack production bundle built cleanly with `dist/manifest.json` updated to `0.2.12`.
  - `npx tsc --noEmit` (Root & Extension): 0 errors across entire workspace.

---

## Prior Session: Extension Pop-out Mode & Locked Vault Autofill Prompt (2026-10-31) · Branch: `dev`

### ✅ What Was Done:

#### Phase 1: Standalone Pop-out Window Mode (`✨ add popout standalone window mode to extension header`)
**Files Changed / Added:**
- `extension/src/background/service-worker.ts`
- `extension/src/popup/App.tsx`
- `extension/src/popup/UnlockScreen.tsx`
- `extension/src/popup/VaultScreen.tsx`
- `extension/src/popup/popup.css`
- `extension/src/services/tabs.ts` (new)

**Key Improvements & Resolutions:**
1. **Background Window Manager (`service-worker.ts`)**:
   - Added tracked `popoutWindowId` with `openPopoutWindow()` helper.
   - Calculates centered positioning on the user's display based on current window dimensions (400 × 620 px).
   - If a pop-out window is already open, focuses it via `chrome.windows.update(popoutWindowId, { focused: true })` instead of spawning duplicate windows.
   - Listens to `chrome.windows.onRemoved` to cleanly reset `popoutWindowId` when closed.
   - Added message handler for `"OPEN_POPOUT"`.
2. **Top Header Pop-Out Button (`App.tsx`, `UnlockScreen.tsx`)**:
   - Detects `isPopout` via URL parameter `?mode=popout`. Sets `data-mode="popout"` on document element.
   - In `App.tsx` top `.header-actions`: added dedicated pop-out button (`ExternalLink` icon, 14px, tooltip: *"Pop out into new window"*) alongside Sync/Refresh, Lock, and Profile Avatar.
   - When running in popout window mode, the button is hidden to prevent redundant pop-out attempts.
   - Added top-right pop-out action in `UnlockScreen.tsx` so users can pop out directly from the master password or PIN screen.
3. **Active Web Tab Resolution Parity (`tabs.ts`, `VaultScreen.tsx`, `App.tsx`)**:
   - Created `getActiveWebTab()` to resolve the active webpage from the last-focused normal browser window when running inside a standalone popout window (preventing the classic `currentWindow` failure where popouts query themselves).
   - Updated `handleAutofill` in `App.tsx` and tab domain matching in `VaultScreen.tsx` to seamlessly target the web page behind the standalone window.
4. **Fluid Sizing in `popup.css`**:
   - Added `html[data-mode="popout"], html[data-mode="popout"] body { width: 100% !important; height: 100% !important; min-width: 0 !important; max-width: none !important; }`.

#### Phase 2: Locked Vault Detection & In-Page Autofill Unlock Prompt (`✨ add unlock vault prompt to inline autofill when locked`)
**Files Changed:**
- `extension/src/background/service-worker.ts`
- `extension/src/content-script/autofill.ts`

**Key Improvements & Resolutions:**
1. **In-Page Locked Form Prompt (`autofill.ts`)**:
   - Replaced silent return on `response?.isLocked` with `showLockedDropdown(target)`.
   - Renders a sleek, isolated Shadow DOM dropdown matching Bitwarden:
     - Header: Vaultr brand logo + amber `LOCKED` status badge.
     - Interactive row: Amber lock icon box, title *"Vault is locked"*, subtitle *"Click to unlock vault & view options"*, and subtle `ExternalLink` hint.
     - On click: Sends `{ type: "OPEN_POPOUT" }` to service worker, instantly focusing or opening the standalone pop-out window, and dismisses the inline dropdown.
2. **Reactive Auto-Populate on Unlock (`service-worker.ts`, `autofill.ts`)**:
   - In `service-worker.ts`, upon successful `UNLOCK`, broadcasts `VAULT_UNLOCKED` event to all open tabs.
   - In `autofill.ts`, listens for `VAULT_UNLOCKED`: if the user is focused on a login/OTP field (or `lastFocusedField` exists), automatically queries `GET_LOGINS_FOR_DOMAIN` and presents matching credentials without requiring a page reload or refocus!

#### Phase 3: Pop-out Mode Autofill Targeting & Resolution Fix (`🐛 fix autofill targeting and tab resolution in popup mode`)
**Files Changed:**
- `extension/src/background/service-worker.ts`
- `extension/src/content-script/autofill.ts`
- `extension/src/popup/App.tsx`
- `extension/src/popup/VaultScreen.tsx`
- `extension/src/services/tabs.ts`

**Key Improvements & Resolutions:**
1. **Origin Tab Tracking (`service-worker.ts`)**:
   - Passed originating `tabId` via URL query parameter (`?mode=popout&tabId=...`) when popping out from either toolbar popup or in-page locked dropdown.
2. **Multi-Tier Web Tab Resolution (`tabs.ts`)**:
   - Tier 0: Direct `tabId` lookup from URL search parameters.
   - Tier 1: Toolbar popup `currentWindow` active tab.
   - Tier 2: `chrome.windows.getLastFocused({ windowTypes: ["normal"], populate: true })` — explicitly bypassing the popout window (`type: "popup"`) to resolve the user's active browser window.
   - Tier 3: `chrome.windows.getAll({ windowTypes: ["normal"], populate: true })` active tab scan.
   - Tier 4: Global active tab fallback.
3. **Pop-out Window Persistence & Target Focus (`App.tsx`)**:
   - In `handleAutofill`: only calls `window.close()` when running in standard toolbar popup mode (`!isPopout`), preventing IPC message abortion and keeping the companion window open.
   - In popout mode, calls `chrome.windows.update(tab.windowId, { focused: true })` to focus the browser window so the user sees the filled credentials immediately.
4. **Reactive Tab Focus Domain Refresh (`VaultScreen.tsx`)**:
   - Added `focus` window event listener so switching tabs in the browser updates VaultScreen matching site credentials automatically when clicking back to the popout window.
5. **Form Field Anchor Selection & In-Page Toast Feedback (`autofill.ts`)**:
   - Replaced generic input selection with login-priority field candidates (password -> email/username -> login text fields), avoiding accidental search bar targeting.
   - Focuses field on autofill and triggers in-page toast feedback (`showInPageToast`).

#### Phase 4: Locked Autofill Prompt Obsidian Theme Redesign (`🎨 redesign locked autofill prompt with sleek obsidian theme`)
**Files Changed:**
- `extension/src/content-script/autofill.ts`

**Key Improvements & Resolutions:**
1. **Eliminated All Yellow / Amber Tones**:
   - Replaced mustard yellow lock SVG (`#f59e0b`) with a radiant silver/zinc lock icon (`#f4f4f5`).
   - Replaced yellow background and yellow borders on the icon box with an elevated obsidian surface (`#18181b`, `border: rgba(255, 255, 255, 0.10)`).
   - Replaced yellow `LOCKED` badge with a clean, understated status pill: `● Vault locked` (`#a1a1aa` on `rgba(255, 255, 255, 0.06)`).
2. **Clear & Punchy Typography**:
   - Replaced repetitive copy ("Vault is locked" / "Click to unlock vault & view options") with clean, direct messaging:
     - Title: `Unlock Vault` (13px, bold `#ffffff`)
     - Subtitle: `Click to unlock and autofill logins` (11.5px, `#94a3b8`)
3. **Interactive White Invert Action Pill**:
   - Replaced faint external link arrow with a dedicated `Unlock →` button pill that smoothly transitions to solid white with dark text on hover (`bg-white text-neutral-900 font-semibold`), matching Vaultr's primary action button specifications.

#### Validation & Build Verification:
- `npx tsc --noEmit`: 0 errors across entire workspace.
- Production webpack build (`npm run build --prefix extension`): Compiled with exit code 0 (`popup.js` 431 KiB).
- History verified: Two atomic commits created (`d5df85a` and `a4cbd4b`).

---

## Prior Session: Passkey Details Harmonization (2026-10-31) · Branch: `dev`

### ✅ What Was Done (Phase 50: Passkey Detail View Harmonization across Web App and Browser Extension)

**Files Changed:**
- `extension/src/popup/VaultScreen.tsx`
- `extension/src/popup/NewEntryForm.tsx`
- `src/app/vault/page.tsx`
- `src/components/vault/NewEntryDialog.tsx`

**Key Improvements & Resolutions:**
1. **Extension Item Details Harmonization (`VaultScreen.tsx`)**:
   - Replaced custom bright-blue box (`rgba(56, 189, 248, 0.05)`), neon green ACTIVE badge, and oversized 22px icon with a standard `.detail-section-box`.
   - Uses standard 32px `.detail-row`s matching Login Credentials, Authenticator, and Website URLs.
   - Status row displays `passkeyRpId` (or "WebAuthn / FIDO2") alongside a clean, subtle emerald `Configured` badge and formatted creation date.
   - Credential row displays truncated Key ID with the standard `CopyBtn` in `.detail-actions`.
2. **Web App Expanded Details Harmonization (`src/app/vault/page.tsx`)**:
   - Removed nested custom card-in-card container (`bg-[var(--surface-hover)] border border-sky-500/20 p-3.5`) and 24px icon.
   - Integrated passkey rows directly into `SectionGroup` separated by standard hairline dividers (`divide-neutral-800/50`).
   - Sizing and padding now match `DetailRow` exactly (`px-3 py-2.5`).
   - Clean `Configured` badge, right-aligned creation date, and copyable Credential ID row.
3. **Edit & Add Dialog Parity (`NewEntryDialog.tsx`, `NewEntryForm.tsx`)**:
   - Replaced jarring dark blue/sky backgrounds with standard theme surface cards (`bg-[var(--surface)] border border-[var(--border)]`).
   - Standardized typography, alignment, subtle `Configured` badges, and understated Unlink buttons in both split view and modal view in the web app and popup form in the extension.
4. **Validation & Verification**:
   - `npx tsc --noEmit`: 0 errors across entire workspace.
   - Extension bundle `npm run build`: Compiled cleanly in 10.7s with 0 errors (`popup.js` 430 KiB).

---

## Prior Sessions:

**Files Changed:**
- `extension/src/popup/App.tsx`
- `extension/src/popup/UnlockScreen.tsx`
- `extension/src/popup/PinPad.tsx`
- `extension/src/popup/VaultScreen.tsx`
- `extension/src/popup/NewEntryForm.tsx`
- `extension/src/popup/SettingsScreen.tsx`
- `extension/src/popup/popup.css`

**Key Improvements & Resolutions:**
1. **Master Password & Unlock Screen Theme Parity (`UnlockScreen.tsx`, `App.tsx`)**:
   - Passed `theme` prop to `<UnlockScreen />` with dual detection via DOM fallback (`html[data-theme="light"]`).
   - Dynamically swapped brand logos: light mode now renders `brand/vaultr-full-light-transparent.png` and `brand/vaultr-lock-light-transparent.svg` with optimal opacity.
   - Removed hardcoded `#0d0d0d` background and border from master password input; input lock icon updated to readable `var(--neutral-400)`.
   - Removed hardcoded `#f4f4f5` background and white glow from biometric button, allowing `.btn-primary` theme rules to render high-contrast black button with white text in light theme.
   - Stripped default button backgrounds, borders, and box shadows from footer links ("Forgot password?" and "Why is this needed?"), ensuring pure text color transitions (`var(--neutral-500)` to `var(--neutral-200)` in dark, and `var(--neutral-500)` to `var(--neutral-100)` in light) with zero background fill.
   - Replaced hardcoded black lock box with `#ffffff` card, subtle shadow, and light mode radial/grid ambient visuals.
2. **PIN Pad Color Contrast Restoration (`PinPad.tsx`, `popup.css`)**:
   - Fixed `.pin-dot-filled` selector typo in `popup.css` (was `.pin-dot.filled`), restoring high-contrast dark dots on light theme.
   - Updated empty PIN dots to soft translucent borders (`rgba(0, 0, 0, 0.16)`) and backspace icon color to `var(--neutral-100)`.
   - Restored elevated white keycaps (`#ffffff` with `var(--border)` and subtle shadow) with crisp zinc numerals (`#18181b`) and subtle sub-lettering.
3. **Buttons, Badges & Interactive States (`popup.css`)**:
   - Overrode `.btn-primary:hover` in light mode to `#000000` with white text, resolving white-on-white text disappearance.
   - Standardized `.btn-fill-badge` and `.btn-expanded-primary` across light mode with zinc backgrounds and crisp borders.
   - Standardized `.btn-expanded-icon` and `.detail-action-btn:hover` to use `var(--surface)` / `var(--surface-2)`.
4. **Form Inputs, Selects & Overlays (`NewEntryForm.tsx`, `App.tsx`, `popup.css`)**:
   - Replaced hardcoded `#09090b` slide-up modal overlay in `App.tsx` and `popup.css` with `var(--bg)` (`#fafafa` in light mode).
   - Replaced hardcoded dark `#0d0d0f` and `#070709` containers in mini generator with `var(--surface)` and `var(--surface-2)`.
   - Enhanced `.form-input`, `.form-select`, and `.search-input` in light mode with `#ffffff` backgrounds, visible placeholders, and distinct focus rings.
5. **Info Banners, Alerts & Text Hierarchy (`VaultScreen.tsx`, `SettingsScreen.tsx`, `popup.css`)**:
   - Fixed passkey banner in `VaultScreen.tsx` by replacing hardcoded white text `#f4f4f5` with `var(--neutral-100)`.
   - Fixed confirmation alert in `SettingsScreen.tsx` by replacing unreadable light pink `#fca5a5` with `var(--danger)`.
   - Refined `.alert-error` in light mode to high-contrast red (`#dc2626` on `rgba(239, 68, 68, 0.08)`).
   - Polished empty states (`.empty-state`, `.empty-state-title`) to clear high-contrast tones.
6. **Validation & Build Verification**:
   - `npx tsc --noEmit` verified with 0 errors across entire workspace.
   - Production extension bundle (`npm run build` in `extension/`) compiled cleanly with 0 errors (`popup.js` 428 KiB).

---

## Prior Sessions:

**Files Changed:**
- `extension/src/popup/GeneratorScreen.tsx`
- `extension/src/popup/CipherScrambleText.tsx`
- `design.md`

**Key Improvements & Resolutions:**
1. **Div-Less & Card-Free Generator Architecture (`GeneratorScreen.tsx`)**:
   - Replaced heavy nested card boxes and 8 cluttered badge chip containers (`CharBreakdown` and `ColorLegend`) with a single cohesive hero canvas.
   - Streamlined hero canvas: 14.5px monospace password display, integrated 1-tap Copy button with emerald feedback, smooth spinning Regenerate button (`RefreshCw`), 4-segment hairline strength bar, and quiet typographic breakdown line (`X uppercase · Y lowercase · Z digits · W symbols`).
2. **Enhanced Semantic Character Color Coding (`CipherScrambleText.tsx`)**:
   - Preserved and polished character distinction: Sky for uppercase (`#38bdf8`), Amber for digits (`#fbbf24`), Rose for symbols (`#fb7185`), and theme-adaptive neutral for lowercase (`var(--neutral-100)`), ensuring maximum contrast across Dark, Light, and Midnight themes.
3. **Div-Less Options & Native Toggle Rhythms**:
   - Replaced 2x2 checkbox grid and isolated toggle boxes with flat hairline setting rows (`border-bottom: 1px solid var(--border)`) and native `.toggle` switches.
   - Password mode: Uppercase (A–Z), Lowercase (a–z), Numbers (0–9), Special Symbols (!@#$), and Avoid Ambiguous Characters.
   - Passphrase mode: Word Count slider, Word Separator mini segmented picker, and Capitalize Words toggle.
   - PIN mode: Length slider (4–16 digits) and Quick Presets pills (4, 6, 8 digits).
4. **Ergonomic Viewport Constraints & Design System Docs**:
   - Constrained layout to `max-width: 440px; margin: 0 auto;` for natural proportions across wide popup modes (`460px`–`620px`).
   - Documented Section 3.8 (Generator Screen & Password Canvas Pattern) in `design.md`.
5. **Validation & Build Verification**:
   - `npx tsc --noEmit` verified and passed with 0 errors across root and packages.
   - Production webpack build (`npm run build` in `extension/`) compiled cleanly with exit code 0 (`popup.js` 424 KiB).

---

### ✅ What Was Done (Phase 47: Unified Settings Navigation Header & 2nd Header Elimination)

**Files Changed:**
- `extension/src/popup/App.tsx`
- `extension/src/popup/SettingsScreen.tsx`
- `extension/src/popup/popup.css`
- `design.md`

**Key Improvements & Resolutions:**
1. **Elimination of Stacked Double Header in Settings**:
   - Completely removed the secondary header bar (`settings-folder-header-bar`) from `SettingsScreen.tsx` across all settings sub-views.
   - Saves 42px of vertical viewport height, allowing sub-page settings to scroll directly beneath the unified header.
2. **Dynamic Top Header Sub-Navigation (`App.tsx`)**:
   - When inside any settings sub-tab (`autofill`, `security`, `themes`, `about`, `change_password`, `sessions`), the top header dynamically replaces the VaultR brand logo with a sleek, div-less back button (`ChevronLeft`) and the sub-page title.
   - When on the root Settings page or other primary tabs (`vault`, `generator`), the top header displays the standard VaultR brand logo.
3. **Context-Aware Header Actions & Hierarchy**:
   - The top header's right actions contextually adapt: Refresh triggers active session reload with spinner when on the Sessions sub-page.
   - Clicking the user avatar or the active bottom nav Settings button navigates back up the settings hierarchy.
4. **Design System Specification Updated (`design.md`)**:
   - Added Section 3.7 formalizing the Unified Top Header & Sub-Navigation pattern across the VaultR ecosystem.
5. **Validation & Build Verification**:
   - Root TypeScript check (`npx tsc --noEmit`) verified and passed with 0 errors.
   - Production webpack build (`npm run build` in `extension/`) compiled cleanly with exit code 0 (`popup.js` 423 KiB).

---

### ✅ What Was Done (Phase 46: Universal Div-Less Settings Redesign & Design System Specification)

**Files Changed:**
- `design.md`
- `extension/src/popup/SettingsScreen.tsx`

**Key Improvements & Resolutions:**
1. **Design System Specification (`design.md`)**:
   - Codified the minimal, div-less, and typography-focused design philosophy across the VaultR ecosystem.
   - Documented theme token references across Obsidian (Dark), Zinc Light, and Midnight (Deep Slate).
   - Specified component patterns: section labels (`.section-label`), segmented controls, flat hairline rows (`borderBottom: 1px solid var(--border)`), navigation rows, form inputs, and modal dialogs.
   - Formalized viewport scaling rules and container bounds (`max-width: 440px; margin: 0 auto;`) across normal (380px), wide (460px), wider (540px), and extended (620px) popup modes.
2. **Div-Less Refactoring Across All Extension Settings Sub-Pages (`SettingsScreen.tsx`)**:
   - **Autofill & Integration (`activeFolder === "autofill"`)**: Eliminated 5 `.settings-card` wrappers and AI-style colored square icon boxes. Organized into 5 clean semantic sections (`DEFAULT PASSWORD MANAGER`, `AUTOFILL BEHAVIOR`, `CAPTURE & MATCHING`, `PASSKEYS & HARDWARE`, `KEYBOARD SHORTCUTS`) using flat rows with subtle 1px hairlines.
   - **Account Security (`activeFolder === "security"`)**: Eliminated 4 card boxes. Restructured Biometric Unlock, Quick PIN, and Auto-Lock timeout into flat hairline rows under `UNLOCK METHODS` and `VAULT TIMEOUT`, with direct navigation rows for Change Master Password and Active Sessions.
   - **About & Resources (`activeFolder === "about"`)**: Removed card containers, simplified the VaultR brand hero section, streamlined Server Connection configuration with direct action, and rendered documentation/support links as clean flat list rows.
   - **Main Settings Menu & Active Sessions**: Wrapped with `max-width: 440px; margin: 0 auto;` to preserve ergonomic reading widths and reachability across wider window modes.
3. **Validation & Build Verification**:
   - `npx tsc --noEmit` verified and passed with 0 errors across root and packages.
   - Production webpack build (`npm run build` in `extension/`) compiled cleanly with exit code 0.

---

### ✅ What Was Done (Phase 45: Div-Less Focused Redesign of Extension Themes & Appearance)

**Files Changed:**
- `extension/src/popup/SettingsScreen.tsx`
- `extension/src/popup/popup.css`

**Key Improvements & Resolutions:**
1. **Div-Less & Card-Free Appearance Architecture (`SettingsScreen.tsx`)**:
   - Replaced heavy nested card boxes (`settings-card`) and borders-on-borders with clean, focused typographic section labels (`THEME`, `WINDOW WIDTH`, `PREFERENCES`).
   - Eliminated AI-like swatch previews, nested dots, and artificial marketing subtitles ("Obsidian", "Crisp & Clean", "Deep Slate").
   - Implemented sleek segmented control for Themes: `[ 🌙 Dark | ☀️ Light | ✨ Midnight ]` with direct theme icons and native active contrast.
   - Implemented matching 4-segment control for Window Sizing: `[ 380px Compact | 460px Wide | 540px Wider | 620px Max ]`.
   - Rendered preferences (Suggestion Badge, Interface Animations) as flat, borderless rows with clean 1px hairline separation.
2. **CSS Cleanup (`popup.css`)**:
   - Removed dead/clunky classes (`.theme-picker-grid`, `.theme-card-option`, `.theme-preview-swatch`, `.theme-preview-dot`).
3. **Validation**:
   - `npx tsc --noEmit` passed with 0 errors across extension and root.
   - Production webpack build (`npm run build`) compiled successfully.

---

### ✅ What Was Done (Phase 44: Extension Wide Mode Centered Content Constraints - Option A)

**Files Changed:**
- `extension/src/popup/UnlockScreen.tsx`
- `extension/src/popup/SettingsScreen.tsx`
- `extension/src/popup/GeneratorScreen.tsx`
- `extension/src/popup/popup.css`

**Key Improvements & Resolutions:**
1. **Unlock Screen Width Containment (`UnlockScreen.tsx`)**:
   - Master Password form, input, and unlock buttons now have `max-width: 340px; margin: 0 auto; width: 100%`, perfectly maintaining standard 380px compact proportions even when popup is in `wide` (460px), `wider` (540px), or `extended` (620px) mode.
   - PIN Pad keypad and dots view are centered and constrained to `maxWidth: 340, margin: "0 auto"`.
   - Unauthorized / Sign-in required view illustration and action buttons are centered and constrained to `maxWidth: 340, margin: "0 auto"`.
   - Footer links ("Forgot password?", "Why is this needed?") align neatly below the form at `maxWidth: 340, margin: "24px auto 0"`.
2. **Settings Screen Master Password Update (`SettingsScreen.tsx`)**:
   - Change Master Password form (`activeFolder === "change_password"`) constrained to `max-width: 380px; margin: 0 auto; width: 100%` so the 3 password inputs and re-encryption action button never stretch into 600px ribbons.
3. **Generator Screen Sizing (`GeneratorScreen.tsx`)**:
   - Generator controls and options constrained to `max-width: 480px; margin: 0 auto; width: 100%` so sliders and checkboxes stay comfortably sized in extended widths.
4. **Bottom Nav Bar Proportions (`popup.css`)**:
   - `.bottom-nav` updated to `grid-template-columns: repeat(3, minmax(0, 160px)); justify-content: center;` so tabs never stretch into awkward 200px+ blocks in 620px mode while border-top remains full-width.
5. **Validation**:
   - Zero-div-clutter design preserved across all affected components.
   - `npx tsc --noEmit` passed with 0 errors across extension and root.
   - Production webpack build (`npm run build`) compiled cleanly.

---

## Prior Session: Android Passkey Discovery & In-Sheet Biometric Assertion (2026-09-28) · Branch: `dev`

### ✅ What Was Done (Phase 43: Fix Chrome "No Available Passkey / Other Device" Prompt via Persistent Candidates & In-Sheet Biometric Assertion)

**Files Changed:**
- `mobile/src/store/vaultStore.ts`
- `mobile/android/app/src/main/res/xml/credential_provider_config.xml`
- `mobile/android/app/src/main/java/com/vaultr/mobile/autofill/AutofillCredentialStore.kt`
- `mobile/android/app/src/main/java/com/vaultr/mobile/autofill/VaultrCredentialProviderService.kt`
- `mobile/android/app/src/main/java/com/vaultr/mobile/autofill/PasskeyAuthActivity.kt`

**Root Cause Analysis & Resolutions:**
1. **Root Cause A: Returning `AuthenticationAction` with ZERO `PublicKeyCredentialEntry`**:
   - In `VaultrCredentialProviderService.kt`, when `isVaultLocked()` was true, the service returned only an `AuthenticationAction("Unlock VaultR")` and zero `PublicKeyCredentialEntry` candidates.
   - When Chrome fires a WebAuthn passkey request (`navigator.credentials.get({ publicKey: ... })`), Android Credential Manager evaluates if any registered provider returned a `PublicKeyCredentialEntry`. If no entry is returned by any provider, Chrome displays its fallback sheet: *"No available passkey for this site. Use a passkey from another device"*.
   - **Resolution**: Removed the early return in `onBeginGetCredentialRequest`. Now queries `findPasskeysInStorage(applicationContext, rpId, allowCredentials)` and **always returns `PublicKeyCredentialEntry` for each matching passkey**, whether locked or unlocked. Chrome displays the VaultR passkey directly in its selector.

2. **Root Cause B: `lock()` in React Native Wiped the Native Store**:
   - In `mobile/src/store/vaultStore.ts` line 652: `lock()` called `clearAutofillCredentials()`. Whenever the user switched from VaultR to Chrome, VaultR locked, wiping all cached credentials from Android `SharedPreferences`. When Chrome queried VaultR, SharedPreferences had 0 items.
   - **Resolution**: Removed `clearAutofillCredentials()` from `lock()`. Sensitive keys in JS memory are purged, but the native Android store remains cached in private app storage and auto-locks safely. `clearAutofillCredentials()` is now strictly reserved for account logout and stale biometric invalidation.

3. **Root Cause C: `syncAutofillStore()` Never Called on Fetch / Mutations**:
   - `syncAutofillStore()` was only triggered once on manual master password unlock. It was never called when items were fetched from the server (`fetchItems`) or when items were created, updated, trashed, or deleted.
   - **Resolution**: Added `syncAutofillStore()` calls after `fetchItems()` and after item mutations (`createItem`, `updateItem`, `trashItem`, `restoreItem`, `deleteItem`). Broadened the filter so any passkey item (even without `login` template) is indexed with normalized domain/RP IDs.

4. **Root Cause D: Missing `allowCredentials` Matching & Base64URL Normalization**:
   - WebAuthn relying parties (such as Google Accounts) provide `allowCredentials: [ { id: "..." } ]` containing the specific credential ID for that account.
   - **Resolution**: Added `normalizeCredentialId(id: String?)` in Kotlin (stripping padding `=`, converting `-` to `+`, `_` to `/`) to harmonize Base64 vs Base64URL differences. Enhanced `findPasskeysInStorage()` to match `allowCredentials` IDs with 100% precision before domain fallback. Added `findPasskeyInStorage()` to retrieve stored passkeys regardless of memory lock state.

5. **Root Cause E: In-Sheet Biometric Authentication on Passkey Selection (`PasskeyAuthActivity.kt`)**:
   - When the user selects the passkey in Android Credential Manager, `PasskeyAuthActivity` is launched via `PendingIntent`.
   - If `AutofillCredentialStore.isVaultLocked()` is true, it displays native Android `BiometricPrompt` (*"Sign in with Passkey - Authenticate to use passkey for user@gmail.com"*).
   - Upon biometric success, it unlocks the vault in memory (`unlockVault`), signs the ECDSA P-256 WebAuthn assertion with `item.passkeyPrivateKey`, and returns `GetCredentialResponse` to Android OS via `PendingIntentHandler`.

6. **Validation & Release Build**:
   - TypeScript checks passed with 0 errors across root and mobile (`npx tsc --noEmit`).
   - Android release build compiled cleanly (`assembleRelease` in 10m 52s, 745 tasks).
   - Generated signed release APK: `mobile/android/app/build/outputs/apk/release/vaultr-v0.2.11-release.apk` (146.7 MB).

---

## Prior Session: Android Passkey Biometric Unlock & Accessibility Autofill Overlay (2026-09-28) · Branch: `dev`

**Fixes & Enhancements:**
1. **Root Cause 1: Broken Unlock Flow in Android Credential Manager**:
   - `VaultrCredentialProviderService` previously assigned `AuthenticationAction("Unlock VaultR")` to launch `MainActivity` (the root React Native launcher).
   - Android Credential Manager expects the target Activity to return an updated `BeginGetCredentialResponse` via `PendingIntentHandler.setBeginGetCredentialResponse(resultIntent, response)` + `setResult(RESULT_OK)` + `finish()`.
   - By launching `MainActivity`, the Credential Manager ceremony was aborted on every unlock attempt.
   - **Resolution**: Pointed `AuthenticationAction` to `PasskeyAuthActivity` with `ACTION_CREDENTIAL_UNLOCK` and `FLAG_MUTABLE`.

2. **Root Cause 2: Destructive Auto-Lock Eviction in `AutofillCredentialStore.kt`**:
   - On auto-lock timeout (5m default), `initialize()` was previously calling `clear(context)`, which removed `KEY_CREDENTIALS` permanently from disk.
   - Even if the user verified biometrics, 0 credentials remained in native storage.
   - **Resolution**: Fixed auto-lock so timeout only clears in-memory cache (`cachedItems = emptyList()`, `lastUnlockedAt = 0L`) while preserving `KEY_CREDENTIALS` in local private storage. Added `unlockVault(context)`, `hasStoredCredentials(context)`, `findPasskeysInStorage()`, and `findMatchesInStorage()`.

3. **Bitwarden-Style Native Biometric Unlock & Dynamic Bottom Sheet Update (`PasskeyAuthActivity.kt`)**:
   - Added `handleCredentialUnlock()` using Android's native `BiometricPrompt` (`BIOMETRIC_STRONG` or `DEVICE_CREDENTIAL`).
   - On biometric success: unlocks vault into memory, retrieves `BeginGetCredentialRequest` via `PendingIntentHandler`, populates matching passkey entries (`PublicKeyCredentialEntry`) and password entries (`PasswordCredentialEntry`), and delivers back to Credential Manager via `setBeginGetCredentialResponse`.
   - Android Credential Manager immediately updates its bottom sheet to display the matching passkeys for that site.
   - User selects the passkey -> `PasskeyAuthActivity` signs ECDSA P-256 WebAuthn assertion -> Web/app logs in seamlessly!

4. **Universal Accessibility Autofill Suggestion Overlay (`VaultrAccessibilityService.kt`)**:
   - **Research**: WebViews, Google Account sign-in screens in Chrome / embedded tabs, banking apps, and custom canvas views do not trigger standard Android `AutofillService` or `CredentialManager` callbacks. Bitwarden solves this with an `AccessibilityService` overlay.
   - **Implementation**: Listens to `TYPE_VIEW_FOCUSED` on editable username/email/password inputs. Extracts package and web domain.
   - Queries `AutofillCredentialStore` for matching accounts.
   - Displays a sleek floating dark-themed suggestion pill (`WindowManager.addView` with `TYPE_ACCESSIBILITY_OVERLAY`): `[VaultR logo] Autofill user@gmail.com   ✕` positioned comfortably above the keyboard.
   - 1-tap on the pill opens `AutofillSearchActivity` directly over the current app (e.g. Google Sign-In) to autofill username and password via `AccessibilityNodeInfo` injection and dismiss.

5. **Validation & Release Build**:
   - Root and mobile TypeScript type checks passed with 0 errors (`npx tsc --noEmit`).
   - Android release build compiled cleanly (`assembleRelease` in 4m 8s, 745 tasks).
   - Generated signed release APK: `mobile/android/app/build/outputs/apk/release/vaultr-v0.2.11-release.apk` (146.7 MB).

---

## Current Session: Remove Manual Passkey Linking in Web App (2026-10-31) · Branch: `dev`

### ✅ What Was Done (Passkey Linking Elimination & Read-Only Enrolled Display)

**Files Changed:**
- `src/components/vault/NewEntryDialog.tsx`

**Key Improvements:**
1. **Removed Manual Passkey Linking**:
   - WebAuthn passkeys are client-bound cryptographic credentials that can only be registered through an active ceremony (`navigator.credentials.create()`) via the Extension or Mobile autofill provider.
   - Removed the remnant `+ Link a passkey` button and its popup dialog in `NewEntryDialog.tsx` that previously generated arbitrary `crypto.randomUUID()` values without private keys.
2. **Conditional Read-Only Enrolled Display**:
   - In both Split view (`renderForm`) and Bento view (`renderBentoFields`), the passkey section is now strictly conditional on `isPasskey === true`.
   - When no passkey is enrolled (e.g. creating a new login or editing a login without a passkey), zero passkey controls or buttons are rendered.
   - When a passkey is enrolled, the user can inspect the relying party (RP ID), creation date, and truncated Credential ID, or click **Unlink passkey** to clear the credentials.
3. **Cross-Platform Parity**:
   - Aligns the Web App with the Extension (`NewEntryForm.tsx`) and Mobile app (`ItemFormScreen.tsx`), which already adhere to this exact behavior.

---

## Prior Session: Transactional Emails Light Theme Redesign & Human Copy (2026-10-31) · Branch: `dev`

### ✅ What Was Done (Clean White/Light Theme & Card-Free Professional Redesign)

**Files Changed:**
- `src/lib/emailTemplates.ts`
- `src/app/api/admin/email/broadcast/route.ts`
- `src/app/api/admin/email/route.ts`
- `src/app/api/admin/smtp/test/route.ts`
- `src/app/api/vault/schedule-delete/route.ts`

**Key Improvements:**
1. **Light & Modern Visual Canvas**:
   - Replaced heavy cyberpunk dark theme (`#050507`, `#0d0d10`, `#131317` with neon gradient borders) with a clean `#ffffff` email card on a soft `#f6f8fa` neutral backdrop.
   - Replaced dark mode logo with dark text wordmark on transparent background (`public/brand/vaultr-full-light-transparent.png`).
   - Removed tacky uppercase pill badges (`END-TO-END ENCRYPTED`, `SECURITY ALERT`) from the header for an elegant, minimal presentation.
2. **Human, Non-Dev Copy & Tone**:
   - Replaced robotic AI security jargon ("military-grade cryptography", "purged blobs") with warm, concise, human copy inspired by Apple, Stripe, and Linear.
   - Refined subject lines (e.g. `842 190 is your Vaultr verification code`).
3. **Typography & Component Polish**:
   - Clean slate headings (`#111827`, 20px, 600 weight) and readable body copy (`#4b5563`, 14px, 1.6 line height).
   - Centered OTP verification code box on `#f9fafb` with subtle `1px solid #e5e7eb` border and spaced digits.
   - Borderless metadata rows for sign-in details and ticket info with soft `#6b7280` labels.
   - Sleek solid black action buttons (`#111827`) and clean red security action buttons (`#dc2626`).
4. **All 9 Default Templates Redesigned**:
   - `device_verification`, `new_device_alert`, `welcome`, `password_changed`, `account_deleted`, `support_reply`, `new_ticket_alert`, `email_verification`, `password_reset`.
5. **Admin & System Email Routes Aligned**:
   - Updated SMTP test route, admin manual email, broadcast email, and vault scheduled deletion email warning to match the clean light design system.

---

## Prior Session: Extension Div-Less Back Button & Minimal Header (2026-10-31) · Branch: `dev`

### ✅ What Was Done (Div-Less Ghost Back Button & Sub-Folder Header Refinement)

**Files Changed:**
- `extension/src/popup/SettingsScreen.tsx`
- `extension/src/popup/popup.css`

**Key Improvements:**
1. **Div-Less Ghost Back Button**:
   - Stripped away the boxed card styling (`border: 1px solid var(--border)`, `background: var(--surface)`) from `.settings-folder-back-btn`.
   - Converted into a sleek, borderless, transparent ghost navigation button with smooth color transition and subtle hover highlight (`rgba(255, 255, 255, 0.08)` / light mode `rgba(0, 0, 0, 0.06)`).
   - Increased icon size to 18px (`<ChevronLeft size={18} />`) for crisp, modern visibility.
   - Synchronized with the right-side header spacer (`32px`) to ensure perfect center alignment of the header title.
2. **Validation**:
   - `npx tsc --noEmit` passed with 0 errors.
   - `npm run build --workspace=extension` compiled cleanly (0 errors).

---

## Prior Session: Extension Settings Minimal Card-Free Version Footer (2026-10-31) · Branch: `dev`

### ✅ What Was Done (Minimalist Card-Free Version Footer)

**Files Changed:**
- `extension/src/popup/SettingsScreen.tsx`

**Key Improvements:**
1. **Eliminated Div Clutter & Boxed Footer Card**:
   - Removed the heavy boxed card container (`border: 1px solid var(--border)`, `background: var(--surface)`, `padding: 18px 14px 14px`) at the bottom of the main settings screen.
   - Removed the repetitive branding logo image, marketing tagline, `VAULTR_EDITION` ("VaultR 2026") pill badge, and "Zero-Knowledge" check badge.
2. **Professional Div-Less Version Footer**:
   - Replaced with a subtle, minimal centered version label (`v{VAULTR_VERSION}`) in clean monospace typography (`color: var(--neutral-500)`).
   - Card-free, uncluttered design adhering to VaultR modal & surface design guidelines.
3. **Validation**:
   - `npx tsc --noEmit` passed with 0 errors.
   - `npm run build --workspace=extension` compiled cleanly (0 errors).

---

## Prior Session: Extension Autofill & Integration Comprehensive Options & UI Restoration (2026-10-31) · Branch: `dev`

### ✅ What Was Done (Comprehensive Autofill & Integration Options, Grouping & Micro-Icons Restoration)

**Files Changed:**
- `extension/src/popup/SettingsScreen.tsx`

**Key Improvements & Architecture:**
1. **Restored Full Semantic Groupings & Options in Autofill & Integration**:
   - **DEFAULT PASSWORD MANAGER**: Native browser password manager takeover toggle, active status pill (`● Active`), contextual browser explanations, and Edge settings shortcut copy chip.
   - **AUTOFILL BEHAVIOR**:
     - *Suggest credentials* with `Sparkles` icon badge and inline dropdown explanation.
     - *Auto-submit form* with `LogIn` icon badge and automatic submission toggle.
     - *Auto-copy 2FA code* with `Clock` icon badge and TOTP clipboard copy toggle.
   - **CAPTURE & MATCHING**:
     - *Match base domain* with `Globe` icon badge and multi-subdomain matching toggle.
     - *Prompt to save passwords* with `KeyRound` icon badge and web form detection toggle.
     - *Prompt to update passwords* with `RefreshCw` icon badge and password change detection toggle.
   - **BROWSER INTEGRATIONS**:
     - *Passkeys & WebAuthn* with `Fingerprint` icon badge, letting users control FIDO2/WebAuthn provider autofill directly from this screen in addition to Account Security (synchronized with `vaultr_passkeys_enabled`).
     - *Badge counter on icon* with `Hash` icon badge, letting users toggle the matching vault credentials count on the extension icon badge (synchronized with `vaultr_show_badge_count`).
   - **KEYBOARD SHORTCUTS**:
     - *Autofill credentials* with styled tactile `<kbd>` keycaps (`⌘ Shift L` / `Ctrl Shift L`).
     - *Copy 2FA TOTP code* with styled tactile `<kbd>` keycaps (`⌘ Shift T` / `Ctrl Shift T`).

2. **Guaranteed Visibility & Smooth Scrolling**:
   - No animation fill-mode traps or opacity keys. All cards render with immediate 100% visibility.
   - Set `.screen-body` bottom padding to `84px` for generous scroll clearance well above the bottom navigation bar.

3. **Typecheck & Production Build Verification**:
   - `npx tsc --noEmit` passed with 0 errors across all workspaces.
   - `npm run build --workspace=extension` compiled successfully with webpack 5 (0 errors).

---

## Prior Session: Extension Dedicated Security Sub-Screens (Change Password & Active Sessions) (2026-10-31) · Branch: `dev`

### ✅ What Was Done (Dedicated Sub-Screens & Sleek Navigation for Password & Sessions)

**Files Changed:**
- `extension/src/popup/App.tsx`
- `extension/src/popup/SettingsScreen.tsx`
- `extension/src/popup/popup.css`

**Key Improvements & Architecture:**
1. **Dedicated Settings Sections in Main Menu & Account Security**:
   - Added **Change Master Password** and **Active Sessions** directly to the main Settings folders list (View A) as first-class settings sections, each with a full clickable area (`.mobile-settings-row`), icon badge (`KeyRound` in amber, `Monitor` in sky blue), title, descriptive subtext, and a sleek `ChevronRight` arrow.
   - Kept both navigation rows inside **Account Security** as well, so users can access them seamlessly from either the main menu or within Account Security.
   - Expanded `SettingsTab` to `"autofill" | "security" | "themes" | "about" | "change_password" | "sessions"`.
   - Added `prevFolder` tracking so the back button on either sub-screen returns to wherever the user came from (Main Settings or Account Security).

2. **Eliminated All CSS Animation Ghosting & Opacity Traps**:
   - Removed `animate-screen-enter` and `animate-slide-left` from `.screen-body` and tab containers which caused Chromium extension popups to composite at `opacity: 0` or clip content.
   - Removed `animate-list-item` and `--i` delays from all settings cards and rows, ensuring 100% immediate and permanent visibility.
   - Adjusted `.animate-list-item` `animation-fill-mode` from `both` to `forwards` as a defensive measure across the popup stylesheet.

3. **Compact Change Master Password Screen**:
   - Minimal layout without nested div clutter.
   - Live 4-tier password strength bar (Too short, Weak, Fair, Good, Strong) with character count counter.
   - Real-time mismatch detection with inline warning pill.
   - Prominent primary action button ("Update Master Password") and zero-knowledge disclaimer.

4. **Dedicated Active Sessions Screen**:
   - Clear overview of all connected devices and browsers with "THIS EXTENSION" highlighted badge.
   - Individual session revocation and bulk "Revoke Others" with safe confirmation dialog.
   - Direct refresh button in the header bar and pre-loading on mount so badge counts are instantly accurate.

5. **Typecheck & Production Build Verification**:
   - `npx tsc --noEmit` passed with 0 errors across root and workspaces.
   - `npx tsc --noEmit --project extension/tsconfig.json` passed with 0 errors.
   - `npm run build --workspace=extension` compiled successfully with webpack 5 (0 errors).

---

## Prior Session: Extension Autofill & Integration Page Scrolling Fix & UI Polish (2026-10-31) · Branch: `dev`

### ✅ What Was Done (Extension Autofill & Integration Page Fix & UI Modernization)

**Files Changed:**
- `extension/src/popup/App.tsx`
- `extension/src/popup/SettingsScreen.tsx`
- `extension/src/popup/popup.css`

**Fixes & Enhancements:**
1. **Full Scrolling & Viewport Chain Fix**:
   - Fixed `minHeight: 0` on `App.tsx`'s main tab containers and tab routes to ensure flex containment from root to subfolder.
   - Removed keyframe slide/enter animations from `.screen-body` to avoid persistent CSS transforms that interfere with mousewheel and touchpad scrolling in Chromium popups.
   - Increased bottom clearance on `.screen-body` to `padding: 12px 14px 80px` (matching VaultScreen) for comfortable clearance above the bottom nav.
   - Boosted scrollbar thumb contrast (`rgba(255, 255, 255, 0.25)` on hover `0.45`) for easy visual tracking and dragging.

2. **Clean Autofill Options Card & Full Visibility**:
   - Restored all 6 options (Suggest credentials, Auto-submit form, Auto-copy 2FA, Match base domain, Prompt save, Prompt update) into a clean, cohesive `.settings-card` matching standard VaultR styling.
   - Compacted Default Password Manager card with active pill badge and Edge copy chip.
   - Kept keycaps on shortcuts card with clean contrast.

2. **Eliminated Button & Logo Hover Size Changes / Jitter**:
   - Back button (`.settings-folder-back-btn`): Removed `transform: translateX(-2px)` on hover and `scale(0.94)` on active, maintaining smooth color and surface brightness transitions without positional jumping.
   - Folder icon boxes (`.mobile-settings-icon-wrap`): Removed `transform: scale(1.05)` on hover and `scale(0.985)` row squish, keeping 36×36px icon wrappers pixel-stable.
   - General buttons (`.btn:active`, `.btn-fill-badge:hover`, `.btn-expanded-primary:hover`, `.btn-expanded-icon:hover`): Removed `translateY(-0.5px)` and `scale(0.98)` distortions across the popup.

3. **Modernized Autofill & Integration Page Layout**:
   - Refactored Default Password Manager card with a sleek active status pill (`Active` with checkmark) and replaced the raw Edge settings URL button with an inline chip box (`edge://...`) and 1-click copy action.
   - Semantically grouped options with uppercase category labels:
     - **Autofill Behavior**: Suggest credentials (`Sparkles`), Auto-submit form (`LogIn`), Auto-copy 2FA code (`Clock`).
     - **Capture & Matching**: Match base domain (`Globe`), Prompt to save passwords (`KeyRound`), Prompt to update passwords (`RefreshCw`).
   - Integrated 28×28px tinted micro-icon badges for each setting row to dramatically enhance visual scannability.
   - Styled keyboard shortcuts with tactile `<kbd>` keycaps (`⌘ Shift L`, `⌘ Shift T` / `Ctrl Shift L`, `Ctrl Shift T`).

4. **Validation & Packaging**:
   - Webpack production build compiled cleanly with zero errors (`npm run build --workspace=extension`).

---

## Prior Session: Custom VaultR AAGUID & Branded Passkey UI (2026-09-27) · Branch: `dev`

### ✅ What Was Done (Phase 41: Custom VaultR AAGUID, Elimination of "iCloud Keychain" RP Label & Bitwarden-Style UI)

**Files Changed:**
- `packages/core/src/webauthn.ts`
- `packages/core/src/types.ts`
- `mobile/android/app/src/main/java/com/vaultr/mobile/autofill/PasskeyAuthActivity.kt`
- `extension/src/background/service-worker.ts`
- `extension/src/content-script/autofill.ts`
- `docs/passkeys/aaguid-metadata.json` (New)
- `docs/passkeys/README.md` (New)

**Fixes & Enhancements:**
1. **Root Cause Analysis: Why Google Accounts Labeled Passkeys as "iCloud Keychain"**:
   - In `packages/core/src/webauthn.ts` and `PasskeyAuthActivity.kt`, the authenticator data (`authData`) embedded an all-zero AAGUID (`00000000-0000-0000-0000-000000000000`).
   - In Google Accounts' internal authenticator directory, all-zero AAGUID is mapped to Apple's legacy anonymous platform authenticator ("iCloud Keychain"), causing Google to display "iCloud Keychain" for newly registered passkeys.

2. **Official VaultR AAGUID Defined & Standardized Across Core, Extension & Android**:
   - RFC 4122 v4 UUID: `"7661756c-7472-4a11-8517-5e839e55720c"`.
   - Hex bytes: `[0x76, 0x61, 0x75, 0x6c, 0x74, 0x72, 0x4a, 0x11, 0x85, 0x17, 0x5e, 0x83, 0x9e, 0x55, 0x72, 0x0c]`.
   - The first 6 bytes in ASCII hex spell `"vaultr"`.
   - Replaced all-zero AAGUID in `@vaultr/core` (`createPasskeyCredential`) and Android Native Credential Manager (`PasskeyAuthActivity.kt`).
   - Added `passkeyAaguid?: string` to `DecryptedLoginPayload` in `@vaultr/core` and persisted in service worker storage.

3. **Bitwarden-Style Branded Passkey Prompt UI (`autofill.ts`)**:
   - **VaultR Brand Mark**: Embedded official VaultR vector shield/keyhole logo in a high-contrast dark badge.
   - **Typography & Chips**: "VaultR" bold brand header with sky-blue "PASSKEY" chip and smooth dismissal `✕`.
   - **Account Card**: Elevated contextual card with dynamic relying party favicon (`google.com/s2/favicons`), RP domain, and username/account indicator.
   - **Security Guarantee**: Added subtle footnote with green shield check: *"End-to-end encrypted in your vault"*.
   - **Bitwarden Action Hierarchy**: Elevated high-contrast primary button with key icon ("Save Passkey" / "Sign In") and secondary "Use Browser".
   - **Unified Brand System**: Applied consistent VaultR logo badge and typography to password save/update prompts as well.

4. **Community AAGUID Registry Entry (`docs/passkeys/`)**:
   - Created `docs/passkeys/aaguid-metadata.json` formatted for `passkeydeveloper/passkey-authenticator-aaguids` with base64 data URIs of light and dark SVG brand marks.
   - Created `docs/passkeys/README.md` documenting AAGUID architecture and RP compatibility.

5. **Build & Type Check Validation**:
   - `@vaultr/core` compiled cleanly (`npm run build`).
   - Extension bundle compiled cleanly (`npm run build` in `extension/`).
   - `npx tsc --noEmit` verified 0 errors across the entire codebase.

6. **Android Release Build (`assembleRelease`)**:
   - Successfully generated signed release APK: `mobile/android/app/build/outputs/apk/release/vaultr-v0.2.11-release.apk` (146.7 MB).
   - Bundled React Native & Expo JavaScript/assets with Hermes bytecode optimization (`App.tsx`, 3231 modules in 143s).
   - Compiled and linked native C++ modules (`worklets`, `quick-crypto`, CMake) across 4 target ABIs (`arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64`).
   - Built with updated VaultR AAGUID (`7661756c-7472-4a11-8517-5e839e55720c`) in `PasskeyAuthActivity.kt`.
   - Signed with production keystore `vaultr-release.keystore` (alias: `vaultr`).

---

## Current Session: Passkey Creation & Browser Prompt Elimination (2026-09-27) · Branch: `dev`

### ✅ What Was Done (Phase 40: Block Browser Passkey Popup During Creation, Iframe Interception & Spec Alignment)

**Files Changed:**
- `extension/src/content-script/webauthn-page.ts`
- `extension/src/content-script/autofill.ts`
- `extension/src/background/service-worker.ts`
- `extension/manifest.json`

**Fixes & Enhancements:**
1. **Blocked All Fallbacks to Browser Passkeys in `interceptedCreate` (`webauthn-page.ts`)**:
   - Eliminated silent fallback calls to `originalCreate(options)` whenever VaultR is locked, passkeys are disabled, creation fails, or the ceremony is unhandled.
   - All failure cases now throw standard WebAuthn `DOMException(..., "NotAllowedError")`, preventing Chrome/Windows Hello from displaying its native passkey prompt.
   - `originalCreate(options)` is now strictly called ONLY if the user explicitly clicked "Use Browser" (`res?.useBrowser === true`).

2. **Differentiated "Use Browser" from Prompt Dismissal (`autofill.ts`, `webauthn-page.ts`)**:
   - Closing the VaultR in-page prompt via `✕` (dismiss) now cleanly cancels the ceremony and throws `NotAllowedError` without triggering the browser's native passkeys.
   - Clicking "Use Browser" explicitly sets `useBrowser: true` to permit the only legitimate delegation to native platform credentials.

3. **In-Page Toast & Error Handling on Locked Vault for Creation (`autofill.ts`)**:
   - Added user feedback toast (`Unlock VaultR to save your passkey`) when passkey creation is attempted while the vault is locked.
   - Sends `error: "locked"` so the interceptor can reject with a descriptive message rather than falling through to Windows Hello.

4. **Multi-Frame & Iframe Interception (`manifest.json`)**:
   - Added `"all_frames": true` to both `webauthn-page.js` and `autofill.js` so passkey creation and authentication inside embedded iframes (e.g. Google Accounts / GSI / identity frames) are properly intercepted instead of bypassing the extension.
   - Set `autofill.js` to `"run_at": "document_start"` with safe `(document.body || document.documentElement)` DOM attachment guards so the message listener is ready immediately when early WebAuthn ceremonies fire.

5. **WebAuthn Level 3 Spec Capability Fix (`webauthn-page.ts`)**:
   - Added `userVerifyingPlatformAuthenticator: true` to `PublicKeyCredential.getClientCapabilities()`. Google specifically verifies this capability to detect whether a platform authenticator with user verification is present.
   - Added defensive optional chaining to `pk.user?.id` serialization in `serializeCreationOptions`.

6. **Service Worker Cleanup (`service-worker.ts`)**:
   - Cleanly extracted `normalizeCredentialId` to the top-level helper section outside of the `onMessage` switch statement.

---

## Current Session: Passkey Sign-In & Creation Deep Fix Across Extension & Android (2026-09-27) · Branch: `dev`

### ✅ What Was Done (Phase 39: Passkey Creation, Assertion & Cross-Platform Alignment)

**Files Changed:**
- `packages/core/src/webauthn.ts`
- `extension/src/background/service-worker.ts`
- `extension/src/content-script/webauthn-page.ts`
- `extension/src/content-script/autofill.ts`
- `mobile/android/app/src/main/java/com/vaultr/mobile/autofill/AutofillCredentialStore.kt`
- `mobile/android/app/src/main/java/com/vaultr/mobile/autofill/PasskeyAuthActivity.kt`
- `mobile/android/app/src/main/java/com/vaultr/mobile/autofill/VaultrCredentialProviderService.kt`

**Fixes & Enhancements:**
1. **Root Cause Analysis: Unpacked Extension Build Gap**:
   - Discovered `extension/dist/webauthn-page.js` was stale (dating back to Sep 14) and `background.js` lacked recent `@vaultr/core` passkey fixes because `npm run build` had not been executed into `extension/dist`.
   - Rebuilt `extension/dist` with Webpack production mode, producing fresh, verified bundles.

2. **WebAuthn Level 3 Spec Compliance (`webauthn.ts`, `service-worker.ts`, `PasskeyAuthActivity.kt`)**:
   - **`clientDataJSON` crossOrigin**: Added `"crossOrigin": false` to both `createPasskeyCredential` and `signPasskeyAssertion` client data payloads per Chromium top-level navigation standards and Google Accounts server-side validators.
   - **Multi-Device Passkey Flags**: Set Backup Eligibility (`BE`, `0x08`) and Backup State (`BS`, `0x10`) flags across creation (`0x5d` = `UP | UV | BE | BS | AT`) and assertion (`0x1d` = `UP | UV | BE | BS`). Strict RPs (e.g. Google Accounts) verify these flags to distinguish syncable passkeys from single-device hardware keys.
   - **Signature Counter (`signCount`)**: Enforced constant `signCount = 0` for syncable passkeys per WebAuthn L3 Section 5.1.4 and FIDO2 specification to prevent clone-detection rejections.

3. **Buffer Allocation & Pooling Safety (`webauthn-page.ts`)**:
   - Sliced `clientDataJSON` directly via `new Uint8Array(encodedClientData).buffer as ArrayBuffer` on both `interceptedCreate` and `interceptedGet` to eliminate V8/Chromium buffer-pooling memory offsets.
   - Hardened `base64UrlToBuffer` and `bufferToBase64Url` with defensive ArrayBuffer/ArrayBufferView copies and type guards.

4. **Android Credential Manager Alignment (`PasskeyAuthActivity.kt`)**:
   - Added `crossOrigin: false` to `clientDataJsonObj` on both registration and assertion.
   - Aligned authenticator flags to `0x5d` (create) and `0x1d` (get) with `signCount = 0`.
   - Handled `callingAppInfo.origin`, package signing certificate hashes (`android:apk-key-hash:...`), and fallback web origins.

5. **Conditional Mediation Silencing & Browser Prompt Takeover Prevention (`webauthn-page.ts`, `autofill.ts`)**:
   - Fixed browser in-built passkey prompt takeover on Google Accounts: overridden `window.PublicKeyCredential.isConditionalMediationAvailable = async () => false;` and return a silent, abort-aware pending Promise when `options.mediation === "conditional"` rather than calling `originalGet(options)` (which was triggering Chrome's native Windows Hello / password manager passkey dialog).
   - Added `credProps: { rk: true }` in `getClientExtensionResults()` and `clientExtensionResults` during passkey creation to explicitly inform relying parties that the credential is a resident key / syncable passkey.
   - Sliced all typed array extractions (`rawId`, `signature`, `clientDataJSON`, `authenticatorData`) via `.slice().buffer` to eliminate V8 small-buffer memory pooling artifacts.
   - Added prompt deduplication guard in `autofill.ts` (`removePasskeyPrompt(true)` on `showPasskeyPrompt` and on `action === "ABORT"`) to prevent ghost or overlapping card instances in the DOM during fast abort/retry authentication cycles.

---

## Current Session: Portaled FolderSelect Floating Dropdown (2026-09-26) · Branch: `dev`

### ✅ What Was Done (Phase 38: Web FolderSelect Floating Popover with createPortal)

**Files Changed:**
- `src/components/vault/FolderSelect.tsx`

**Fixes & Enhancements:**
1. **Teleported Dropdown to `document.body`**:
   - Replaced trapped `absolute` positioning inside scrollable ancestor divs with `createPortal(..., document.body)`.
   - Used `position: fixed` with dynamic `getBoundingClientRect()` measurement on trigger button.
   - Dropdown now pops out over dialog modals, eliminating clipping and preventing parent scroll container expansion.

2. **Smart Viewport-Aware Placement**:
   - Automatically detects available vertical viewport space (`window.innerHeight - rect.bottom`) and flips above the trigger (`bottom: window.innerHeight - rect.top + 6`) if space below is constrained.

3. **Scroll Bleed Prevention**:
   - Added `overscroll-contain` to the folder options list (`max-h-56 overflow-y-auto overscroll-contain`) so scrolling inside the folder list does not bubble up to scroll the parent dialog panel.
   - Added captured window scroll and resize listeners to smoothly reposition the dropdown.

4. **Click-Outside & Escape Dismissal**:
   - Updated `handleClickOutside` with `dropdownRef` to distinguish clicks inside the portaled menu from outside clicks.
   - Added `Escape` keyboard shortcut listener to dismiss the open menu cleanly.
   - Clamped horizontal coordinates to prevent overflowing off either edge of the viewport.
   - Auto-dismisses dropdown if parent scroll moves the trigger button out of view.

---

## Current Session: Unified Passkey Unlinking Across All Clients (2026-09-25) · Branch: `dev`

### ✅ What Was Done (Phase 37: Unified Passkey Unlinking Across Web, Mobile, and Extension)

**Files Changed:**
- `mobile/src/screens/ItemFormScreen.tsx`
- `extension/src/popup/NewEntryForm.tsx`
- `src/components/vault/NewEntryDialog.tsx`

**Fixes & Enhancements:**
1. **Mobile App (`ItemFormScreen.tsx`)**:
   - Pruned `"passkey"` from `tagsStr` in state immediately when "Unlink Passkey" is tapped.
   - Filtered `"passkey"` from `tagsList` on save when unlinked (`!passkeyData?.isPasskey`), preventing ghost passkey tags from persisting in the database.
   - Guarded `passkeyData` initialization on edit to check for actual credentials (`p.isPasskey || p.passkeyCredentialId`) rather than resurrecting state solely from stale tags.

2. **Browser Extension (`NewEntryForm.tsx`)**:
   - Added `passkeyData` state management to track linked credentials in edit mode.
   - Added an **"Unlink passkey"** red action link to the `PASSKEY ENROLLED` card header.
   - Stripped `"passkey"` from `tags` state on unlink click.
   - Conditionally attached passkey properties to the encrypted payload on save only when `passkeyData?.isPasskey` is true.
   - Filtered `"passkey"` from `parsedTags` on save when unlinked.

3. **Web App (`NewEntryDialog.tsx`)**:
   - Synchronized immediate removal of `"passkey"` from the dialog's `tags` input state upon tapping "Unlink passkey" in both primary and simplified views.

---

## Current Session: Extension URL Open/Launch Button (2026-09-24) · Branch: `dev`

### ✅ What Was Done (Phase 36: Extension URL Open/Launch Button Parity)

**Files Changed:**
- `extension/src/popup/VaultScreen.tsx`
- `extension/src/popup/NewEntryForm.tsx`
- `extension/src/popup/popup.css`

**Features & Improvements:**
1. **Open URL button in DetailRow (`VaultScreen.tsx`)**:
   - Added `OpenUrlBtn` component using `ExternalLink` icon from `lucide-react`.
   - Uses `className="detail-action-btn"` matching dimensions (20x20), border-radius (5px), and neutral color tokens identical to `CopyBtn` and `MaskedValue` (`Eye`/`EyeOff`).
   - Opens URL safely in a new browser tab via `chrome.tabs.create({ url: target })` with fallback to `window.open(target, "_blank", "noopener,noreferrer")`.
   - Normalizes protocol (`https://` prefix added if missing, matching mobile `handleLaunchUrl`).
   - Placed directly adjacent to `CopyBtn` in `.detail-actions`, mirroring mobile `FieldRow` launch behavior.
   - Automatically detects website/URL/URI fields or explicit `isUrl` prop (including custom fields of type `"url"` and item domain fallback).

2. **Open URL button in NewEntryForm (`NewEntryForm.tsx`)**:
   - Added `ExternalLink` launch button to URL input rows when a URL is present (`u.trim()`), styled with `.btn.btn-ghost` matching form controls.

3. **Smooth styling transitions (`popup.css`)**:
   - Added `transition: color 0.15s ease, background 0.15s ease;` to `.detail-action-btn`.

---

## Current Session: Extension Autosave Edge Case Fixes (2026-09-23) · Branch: `dev`

### ✅ What Was Done (Phase 35: Extension Autosave Hardening)

**Files Changed:**
- `extension/src/content-script/autofill.ts`
- `extension/src/background/service-worker.ts`

**Bugs Fixed:**

1. **Locked-vault save prompt** — `GET_LOGINS_FOR_DOMAIN` returned `[]` when the vault was locked → `checkAndShowSavePrompt` saw an empty logins list and assumed it was a new credential, showing a "Save password?" prompt the user couldn't actually act on. Fixed by adding `isLocked: boolean` to the service-worker response. Both the `focusin` dropdown handler and `checkAndShowSavePrompt` now bail immediately when `isLocked === true`.

2. **Split-page login flows (username first, password second)** — Sites like Google, Microsoft, Amazon use a two-step flow where the username is typed on page 1, then the page navigates to show the password field. On the password page `findUsernameField()` found nothing because the username field was gone. Fixed via a `sessionStorage`-backed cross-page username memory (`vaultr_xpage_*`) with a 5-minute TTL and domain validation. The username is saved on `focusout` of any username-like field; `checkAndShowSavePrompt` falls back to it when the in-page search returns empty. The stored value is cleared after use.

3. **Auto-submit on page 1 of split flow** — `fillCredential()` auto-submitted the form even on the username-only first page, causing a page navigation before the password was ever entered. Fixed by checking that the form actually contains a visible password field before calling `requestSubmit()`.

4. **Overly permissive submit-button detection** — The click interceptor matched ANY `button:not([type])`, including navigation, dismiss, and clear buttons. Extracted into `isSaveExcludedButton()` with an expanded exclusion regex that also catches `dismiss`, `forget`, `clear`, `reset`, `navigation`, and `nav-` class patterns.

5. **Password length threshold** — Raised minimum captured password length from 4 to 6 characters to avoid false positives on short PINs and OTP inputs.

6. **Vault locked — autofill dropdown** — The suggestion dropdown now silently skips rendering when the vault is locked (previously it would just show nothing, but still performed the async message round-trip and the response check was missing).

---

## Current Session: PR #18 Security Audit Merge & Remediation Patch (2026-09-20) · Branch: `dev`

### ✅ What Was Done (Phase 34: PR #18 Security Remediation Integration & Unlink Fix)
- **Fetched and Audited PR #18 Commits (`pull/18/head`)**:
  - Merged PR #18 addressing critical-to-medium security findings:
    - Replaced mobile auth loopback `fetch` in `mobile-login` and `mobile-register` with direct `auth.api.signInEmail` / `signUpEmail`, eliminating SSRF and Host-header credential leakage.
    - Added atomic row-level conditional `UPDATE` inside `db.transaction` for attachment quotas (`storage_used_bytes + size <= storage_quota_bytes`) with automatic S3 rollback on failure.
    - Fixed SQL folder wildcard injection in `src/app/api/vault/folders/route.ts` using PostgreSQL native literal prefix function `starts_with`.
    - Patched runtime dependencies: `next@16.3.5`, `better-auth@1.7.5`, `nodemailer@10.0.10`, `copy-webpack-plugin@14.0.0`, `expo@57.0.24`, `react-native@0.86.3`.
- **Patched Account Unlinking Bug (`src/app/settings/account/page.tsx`)**:
  - Identified Better Auth 1.7.5 schema mismatch where `/unlink-account` matches against internal `account.id` rather than provider `account.accountId`.
  - Updated `handleUnlink` and UI button invocation to pass `p.id` with `p.providerId` fallback, ensuring 100% interoperability across Better Auth 1.6 and 1.7.
- **Resolved EAS Config in `mobile/app.json`**:
  - Maintained both `expo-secure-store` in plugins and `extra.eas.projectId` configuration.
- **Pre-Commit Type Gate & Verification**:
  - Root `npx tsc --noEmit`: Passed (0 errors).
  - Mobile `npx tsc --noEmit`: Passed (0 errors).
  - Core build (`@vaultr/core`): Passed.
  - Extension build (`@vaultr/extension`): Passed.

### 📋 What's Planned Next
- Merge `dev` into `main` and sync remote repository.
- Rebuild Portainer production stack.

---

## Current Session: Database Migration 0008 & Mobile Google Auth Guard (2026-09-19) · Branch: `dev`

### ✅ What Was Done (Phase 33: Drizzle Migration 0008 & Mobile Google Route Hardening)
- **Generated Drizzle Migration 0008 (`0008_thin_mockingbird.sql`)**:
  - Identified root cause of production server error: `column "custom_folders" does not exist` on `user_profiles`.
  - Ran `npx drizzle-kit generate` to generate migration `0008_thin_mockingbird.sql`:
    - Adds `custom_folders text[] DEFAULT '{}'::text[]` to `user_profiles`.
    - Adds `scheduled_delete_at timestamp with time zone` to `user_profiles`.
    - Updates cascade delete constraints across `account`, `session`, and `twoFactor` tables.
    - Updated `drizzle/migrations/meta/_journal.json` and `0008_snapshot.json`.
- **Hardened Mobile Google Auth Route (`src/app/api/auth/mobile-google/route.ts`)**:
  - Replaced wildcard `select().from(userProfiles)` with explicit projection `{ displayName, avatarUrl, disabled }`.
  - Added safe error boundary guard around profile query to prevent unhandled 500 crashes during schema migration rollouts.
- **Pre-Commit Type Gate & DoD Verification**:
  - Root `npx tsc --noEmit` verified with 0 errors.

### 📋 What's Planned Next
- Deploy updated migrations to production container and test Google login on mobile.
- Open and merge GitHub PR from `dev` into `main`.

---

## Current Session: Version Bump to v0.2.11 (2026-09-19) · Branch: `dev`

### ✅ What Was Done (Phase 32: Universal Version Bump to v0.2.11 & Manifest Synchronization)
- **Canonical Version Source of Truth Updated (`packages/core/src/version.ts`)**:
  - `VAULTR_VERSION = "0.2.11"`, `VAULTR_MOBILE_VERSION = "0.2.11"`, `VAULTR_BUILD_NUMBER = "2026.09.19"`.
- **Synchronized Manifests Across All Workspaces**:
  - `package.json` $\rightarrow$ `"version": "0.2.11"`.
  - `packages/core/package.json` $\rightarrow$ `"version": "0.2.11"`.
  - `mobile/package.json` $\rightarrow$ `"version": "0.2.11"`.
  - `mobile/app.json` $\rightarrow$ `"version": "0.2.11"`.
  - `mobile/android/app/build.gradle` $\rightarrow$ `versionCode 11`, `versionName "0.2.11"`.
  - `extension/package.json` $\rightarrow$ `"version": "0.2.11"`.
  - `extension/manifest.json` $\rightarrow$ `"version": "0.2.11"`.
- **Changelog Updated (`src/app/changelog/page.tsx`)**:
  - Added release notes for `v0.2.11` ("Passkeys, Standalone Release & Quick PIN Ecosystem") marked as latest.
- **Pre-Commit Type Gate & DoD Verification**:
  - Root `npx tsc --noEmit` passed with 0 errors.
  - Mobile `npx tsc --noEmit` passed with 0 errors.

### 📋 What's Planned Next
- Open and merge GitHub PR from `dev` into `main`.
- Final testing on device and production staging.

---

## Current Session: Android Private Release Keystore & Signing Setup (2026-09-19) · Branch: `dev`

### ✅ What Was Done (Phase 31: Private Release Keystore & Standalone Signing Pipeline)
- **Private Keystore Generation (`vaultr-release.keystore`)**:
  - Generated a dedicated 2048-bit RSA PKCS12 release keystore valid for 10,000 days (~2054) via Java 17 `keytool`.
  - Configured distinguished name credentials (`CN=VaultR, OU=VaultR Security, O=VaultR`).
  - Isolated from version control via `.gitignore` (`*.keystore`).
- **Gradle Release Signing Pipeline Configuration (`mobile/android/app/build.gradle`)**:
  - Configured `signingConfigs.release` reading keystore file and credentials from `local.properties` (or Gradle properties), with dynamic fallback to `debug` if absent.
  - Dynamically switches `buildTypes.release` to `signingConfigs.release` whenever `vaultr-release.keystore` is present.
  - Stored local credentials in `mobile/android/local.properties` (git-ignored, zero secret leaks).
  - Validated configuration via `app:validateSigningRelease` $\rightarrow$ `BUILD SUCCESSFUL`.
- **Standalone Production APK Re-Compilation & Verification**:
  - Re-compiled the standalone release APK via `./gradlew assembleRelease --no-daemon` in 1m 15s.
  - Verified APK signature using Android SDK `apksigner verify --verbose --print-certs`:
    - Scheme: APK Signature Scheme v2 (`true`).
    - Signer: `CN=VaultR, OU=VaultR Security, O=VaultR`.
    - Certificate SHA-256: `afea71eef4b2d94f7e957f2a4aa8e899703487d0fea48a86cec19ddf66c3f5e5`.
- **Device Staging**:
  - Cleaned up previous debug-signed installation on connected phone (`192.168.1.41:40811`).
  - Staged signed release APK to device's `/sdcard/Download/vaultr-v0.2.10-release.apk` for easy on-device installation.
- **Code Quality & DoD Verification**:
  - `npx tsc --noEmit` on root and `mobile/` both pass with zero errors.

### 📋 What's Planned Next
- Complete installation of the new release APK on the device (via Downloads or ADB).
- Verify Google OAuth, Master Password unlock, and biometrics.

---

## Current Session: Android Final Standalone Release Build (2026-09-19) · Branch: `dev`

### ✅ What Was Done (Phase 30: Final Standalone Release APK Compilation & Deployment)
- **Production Release Build Compilation (`assembleRelease`)**:
  - Compiled the final, standalone release APK using Gradle 9.3.1 and Java 17 LTS via `./gradlew assembleRelease --no-daemon`.
  - Full production JavaScript bundle pre-compiled into Hermes bytecode (`index.android.bundle`), eliminating all runtime dependencies on Metro bundlers or dev servers.
  - Pre-compiled and linked native C++ libraries (`RelWithDebInfo`) for all 4 Android architectures: `arm64-v8a`, `armeabi-v7a`, `x86`, and `x86_64`.
  - Embedded all icons, splash screens, vector graphics, and fonts directly into the APK assets.
  - Output artifact: `vaultr-v0.2.10-release.apk` (146 MB, optimized, signed with release signing config).
- **Physical Device Wireless Installation & Launch**:
  - Transferred `vaultr-v0.2.10-release.apk` directly to `/data/local/tmp/` on connected phone (`192.168.1.41:40811`).
  - Executed `pm install -r -d` on the device $\rightarrow$ `Success`.
  - Cleaned up staging temp files from the device.
  - Launched `com.vaultr.mobile/.MainActivity` directly on the phone.
- **Expo SDK 58 Forward-Compatibility Analysis**:
  - Audited codebase against Expo SDK 58 Beta & React Native 0.88 changes:
    - Identified removal of `InteractionManager` (to be migrated to `requestIdleCallback`).
    - Identified Android 15/16 edge-to-edge `StatusBar` changes (to migrate to `expo-status-bar`).
- **Code Quality & DoD Verification**:
  - All type checks pass (`npx tsc --noEmit` and `mobile/tsconfig.json`).
  - Working tree is clean.

### 📋 What's Planned Next
- Test Google Sign-In and Master Password vault unlock on the newly installed release APK.
- Verify biometrics and credential manager/autofill sheet on the release APK.

---

## Current Session: Android Standalone APK Build & Cross-Platform OAuth Hardening (2026-09-19) · Branch: `dev`

### ✅ What Was Done (Phase 29: Standalone Android Compilation & Private IP OAuth Resolution)
- **Private IP Rejection Root Cause Fix (`mobile/src/services/googleAuth.ts`, `src/app/api/auth/mobile-google/route.ts`)**:
  - Identified root cause of Google `Error 400: invalid_request (device_id and device_name are required for private IP)`: Google OAuth strictly prohibits RFC 1918 private LAN IPs (`192.168.x.x`, `10.x.x.x`) in redirect URIs.
  - Implemented `getSafeGoogleRedirectUri(serverUrl)`: automatically normalizes LAN IP addresses to `http://localhost:3000/api/auth/mobile-callback` when running on Android with ADB reverse port forwarding.
  - For iOS native clients, implemented `getReversedClientId(clientId)` routing via Apple's native `ASWebAuthenticationSession` scheme (`com.googleusercontent.apps.<prefix>:/oauth2redirect`) with PKCE, completely eliminating web bounce redirects on iOS.
  - Standardized OAuth `response_type` to `"code"` with PKCE code challenges, ensuring credentials pass through HTTP 302 redirects without hash fragment loss.
  - Updated backend `POST /api/auth/mobile-google` to dynamically select the appropriate client ID and conditionally omit `client_secret` for public native clients.
- **Wireless ADB Reverse Proxy Setup**:
  - Configured ADB reverse port forwarding for the connected Android device (`192.168.1.41:40811`):
    - Port `8081` $\rightarrow$ Metro bundler
    - Port `3000` $\rightarrow$ Next.js server & [`src/proxy.ts`](file:///d:/Projects/_vaultr/src/proxy.ts)
    - Port `9005` $\rightarrow$ MinIO S3 storage
- **Standalone Android APK Compilation & Deployment**:
  - Configured Android SDK location (`sdk.dir`) and Java 17 environment for Gradle 9.3.1.
  - Successfully compiled the standalone debug APK (`D:\Projects\_vaultr\mobile\android\app\build\outputs\apk\debug\app-debug.apk`, 277MB) via `./gradlew assembleDebug`.
  - Streamed, verified, and installed `com.vaultr.mobile` onto the connected device via ADB.
  - Launched `com.vaultr.mobile/.MainActivity` in the foreground on the phone.
  - Preserved all native Android services (`VaultrAutofillService`, `VaultrCredentialProviderService`, `VaultrAccessibilityService`, `VaultrTileService`, `AutofillSearchActivity`, `PasskeyAuthActivity`).
- **Workspace Scripts Alignment (`mobile/package.json`)**:
  - Updated mobile workspace scripts to use `expo start --go` for development and reserved `build:android` / `build:ios` for native runs.
- **Code Quality & DoD Verification**:
  - Verified `npx tsc --noEmit` and `mobile/tsconfig.json` compile with zero errors.
  - Working tree is clean and commits are structured with standard emojis.

### 📋 What's Planned Next
- Verify Google Sign-In and Master Password vault unlock on the newly installed standalone Android APK.
- Test biometric Face ID / Fingerprint enrollment inside the standalone build (`USE_BIOMETRIC`, `USE_FINGERPRINT`).
- Test Android 14+ Credential Provider & system autofill sheet integration with the backend vault API.

---


## Current Session: iOS Configuration & Cross-Platform Parity (2026-09-19) · Branch: `dev`

### ✅ What Was Done (Phase 27: iOS Target Configuration & Lifecycle Resilience)
- **iOS Manifest & EAS Configuration (`mobile/app.json`, `mobile/eas.json`)**:
  - Added `"ios"` section to `mobile/app.json` with required `bundleIdentifier: "com.vaultr.mobile"`, `buildNumber: "10"`, `supportsTablet: true`, and complete permission strings (`NSFaceIDUsageDescription`, `NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`).
  - Added iOS simulator build profile to `mobile/eas.json` under `preview` (`"ios": { "simulator": true }`) and App Store distribution profile under `production`.
- **iOS Face ID Auto-Lock Infinite Loop Prevention (`mobile/src/services/autoLock.ts`)**:
  - Updated `AppState` change listener to only register `lastBackgroundTimestamp` when transitioning to true `"background"`.
  - Excluded transitional `"inactive"` state, preventing iOS Face ID / system prompt presentations from triggering an immediate lock loop when auto-lock timeout is set to "Immediate".
  - *Commit*: `c857f4c` (`📱 configure ios bundle target and fix immediate autolock on ios`)

---

## Current Session: Medium Severity Issues & Edge Cases (2026-09-19) · Branch: `dev`

### ✅ What Was Done (Phase 26: Medium Severity Ecosystem Issues & Parity Hardening)
- **Fix 1 — Trailing Slash Normalization in Extension Service Worker (`extension/src/background/service-worker.ts`)**:
  - Created centralized `normalizeServerUrl(url)` and `getServerBaseUrl()` helpers that trim and strip trailing slashes.
  - Normalized `state.serverUrl` on startup, in `SET_SERVER_URL`, and in `getApiClient()`, preventing duplicate slashes (`//api/me`, `//api/vault/folders`) that break reverse proxies.
  - *Commit*: `aa16eab` (`🌐 normalize extension server url and strip trailing slashes`)
- **Fix 2 — Custom Empty Folders in Extension Vault Filter (`extension/src/popup/App.tsx`, `extension/src/popup/VaultScreen.tsx`)**:
  - Passed server custom folders array (`folders`) from `App.tsx` down to `VaultScreen`.
  - Merged server-defined custom folders with item-derived folders into a unified, deduplicated, sorted list so empty folders created on Web/Mobile appear in the extension filter.
  - *Commit*: `67a8494` (`✨ show custom server folders in extension vault filter`)
- **Fix 3 — Imported & Legacy Notes Display Parity (`extension/src/popup/VaultScreen.tsx`)**:
  - Updated the private notes section for non-note templates (`login`, `card`, `address`, `profile`) to check `decrypted.entryNotes || decrypted.note`.
  - Enables immediate viewing and copying of notes imported from Bitwarden/1Password or created in mobile where `payload.note` is used.
  - *Commit*: `582fa0c` (`🎨 display imported and legacy notes for non-note items in extension`)
- **Fix 4 — Session Storage & Idle Timer Throttling (`src/hooks/useVaultSession.ts`, `src/context/VaultContext.tsx`)**:
  - Throttled `refreshVaultSession` writes in `useVaultSession.ts` to at most once per 30 seconds unless forced, eliminating synchronous serialization overhead.
  - Throttled activity event handling (`mousemove`, `keydown`, `scroll`, etc.) in `VaultContext.tsx` to at most once every 2 seconds, preventing main-thread stuttering during cursor navigation.
  - *Commit*: `e07a9b9` (`⚡ throttle session storage refreshes and idle activity events`)
- **Fix 5 — Extension Runtime lastError Warning Suppression (`extension/src/popup/App.tsx`)**:
  - Added `if (chrome.runtime.lastError) return;` across all `chrome.runtime.sendMessage` and `chrome.tabs.sendMessage` callbacks in the popup.
  - Completely silenced `Unchecked runtime.lastError: The message port closed before a response was received` console warnings on popup dismissal.
  - *Commit*: `2d18d92` (`🩹 guard chrome runtime lastError across extension popup callbacks`)
- **Fix 6 — Mobile Remote Password Change Stale PIN Fallback (`mobile/src/screens/UnlockScreen.tsx`)**:
  - Wrapped `unlock(res.password)` in a dedicated try/catch inside `handlePinSubmit`.
  - When PIN decryption succeeds with an obsolete master password changed remotely, automatically clears the stale PIN via `clearPin()`, switches to `"password"` unlock mode, and displays an informative alert to the user.
  - *Commit*: `9df37b9` (`📱 add stale pin detection and password fallback on mobile`)
- **Fix 7 — Accurate Password Target Selection on Change-Password Forms (`extension/src/content-script/autofill.ts`)**:
  - Implemented `findTargetPasswordField()` to detect `autocomplete="new-password"` or analyze field position in 3-field change-password forms (Old, New, Confirm).
  - Ensures password save and update prompts capture the newly entered password rather than the old/current password.
  - *Commit*: `4d6b683` (`🧩 detect new password field accurately on change password forms`)

---

## Current Session: Critical Ecosystem Bug Fixes & Hardening (2026-09-19) · Branch: `dev`

### ✅ What Was Done (Phase 25: Critical Ecosystem Bug Fixes & Parity Hardening)
- **Fix 1 — Extension PIN Wipe Protection (`extension/src/background/service-worker.ts`)**:
  - Guarded `tryRestoreSession()` against wiping stored PIN data on transient network errors, timeouts, or temporary offline status.
  - Ensured credentials (`vaultr_pin_blob`, `vaultr_pin_enabled`, `vaultr_pin_failed_attempts`) are only cleared when the server explicitly returns an HTTP 401 or 403 unauthorized response.
  - *Commit*: `dd54977` (`🛡️ prevent pin wipe on transient network errors in extension`)
- **Fix 2 — Active Sessions Management in Extension (`extension/src/background/service-worker.ts`)**:
  - Implemented missing background message handlers for `GET_SESSIONS`, `REVOKE_SESSION`, and `REVOKE_ALL_SESSIONS`.
  - Wired handlers to `/api/settings/sessions`, enabling the extension's Account Security UI to fetch active sessions, revoke individual client sessions, and revoke all other sessions.
  - *Commit*: `dd123d1` (`🌐 add active sessions management handlers to extension service worker`)
- **Fix 3 — Mobile OAuth Callback User Profile Metadata (`src/app/api/auth/mobile-callback/route.ts`)**:
  - Appended user profile fields (`email`, `name`, `avatarUrl`) as query parameters to the mobile app redirect URL scheme (`vaultr://auth/callback`).
  - Allows `mobile/src/store/vaultStore.ts` to immediately populate user profile metadata upon Google / OAuth login without requiring an extra roundtrip fetch.
  - *Commit*: `1713612` (`📱 include user profile metadata in mobile oauth callback deep link`)
- **Fix 4 — Passkey Account Overwrite Guard (`extension/src/background/service-worker.ts`)**:
  - Enforced dual domain and username (`targetUser`) matching in `WEBAUTHN_CREATE` before updating an existing vault item with newly registered passkey credentials.
  - Prevents secondary or separate accounts under the same domain from overwriting the primary user's vault entry.
  - *Commit*: `99afd1c` (`🔑 prevent passkey account overwrite for matching domain`)
- **Fix 5 — Content Script Autofill Preferences & Form Auto-Submit (`extension/src/content-script/autofill.ts`)**:
  - Added form auto-submission logic in `fillCredential()` respecting the `autofill_submit` setting with a 150ms delay for framework state reconciliation.
  - Verified `autofill_enabled` setting before showing suggestion dropdowns on focus.
  - Verified `vaultr_prompt_save` and `vaultr_prompt_update` settings before displaying credential capture overlays.
  - Filtered out eye/reveal toggle buttons and cancel/close buttons in submit click detection.
  - *Commit*: `806be91` (`🧩 enforce autofill preferences and auto-submit in content script`)
- **Fix 6 — Admin User Deletion S3 Storage Purge (`src/app/api/admin/users/[uid]/route.ts`, `src/lib/storage.ts`)**:
  - Added `deleteAvatar(uid)` and `deleteAllUserAttachments(uid)` to the admin user deletion route before removing Better Auth user records.
  - Enhanced `deleteAvatar` in `src/lib/storage.ts` to delete all objects by user prefix from `AVATAR_BUCKET`, preventing orphaned S3 blobs.
  - *Commit*: `8239be4` (`🗄️ purge s3 attachments and avatar when admin deletes user`)
- **Fix 7 — Extension Soft-Delete / Trash Parity (`extension/src/background/service-worker.ts`)**:
  - Aligned `DELETE_ITEM` in the extension with Web and Mobile by soft-deleting items to Trash (`deletedAt: ISO timestamp`) via `api.updateItem(id, { deletedAt })`.
  - Added support for permanent deletion (`permanent: true`) and added `RESTORE_ITEM` message handler.
  - *Commit*: `2c8e1e2` (`♻️ align extension item deletion with vault trash parity`)

---

## Current Session: Extension Smooth Animations & Motion Polish (2026-09-19) · Branch: `dev`

### ✅ What Was Done (Phase 24: Smooth Animations Throughout the Extension)
- **Mobile-Quality Motion System (`extension/src/popup/popup.css`)**:
  - Designed and implemented a cohesive GPU-accelerated motion system with spring easing (`cubic-bezier(0.16, 1, 0.3, 1)`):
    - `@keyframes screen-enter`: 0.24s fade + subtle translateY(8px) entrance for top-level screens.
    - `@keyframes slide-in-right`: 0.22s directional slide + fade from right for folder drill-downs.
    - `@keyframes slide-in-left`: 0.22s directional slide + fade from left when returning to root list.
    - `@keyframes list-item-in`: staggered reveal with CSS custom property `--i` (26ms delay multiplier per item, capped at 12).
    - `@keyframes slide-up`: 0.28s spring slide-up from bottom for New Entry & Edit overlays.
    - `@keyframes pop`: snappy 0.24s scale-pop feedback for copy checkmark and interactive confirmations.
    - `@keyframes nav-underline`: animated 24px wide underline transition on bottom navigation tab selection.
  - Enhanced micro-transitions with spring physics:
    - `.toggle-slider::before`: spring transition on knob travel (`0.22s cubic-bezier(0.16, 1, 0.3, 1)`) + active scale-down for tactile feedback.
    - `.settings-folder-back-btn`: spring hover nudge (`translateX(-2px)`) and active press (`scale(0.94)`).
    - `.mobile-settings-row`: smooth background color + spring press feedback (`scale(0.985)`) + icon zoom on hover (`scale(1.05)`).
    - `.theme-card-option`: hover lift (`translateY(-2px)`) and active press feedback (`scale(0.97)`).
    - `.item-row`: smooth hover fade + active press feedback (`scale(0.99)`).
  - 100% gated by the existing `html[data-animations="disabled"] * { animation: none !important; transition: none !important; }` global guard tied to the "Show animations" setting.
- **Settings Screen Transitions (`extension/src/popup/SettingsScreen.tsx`)**:
  - Added directional state management (`animDir`, `animKey`) with `navigateToFolder` and `navigateBack`.
  - Applied `.animate-slide-right` on folder entrance and `.animate-slide-left` on returning to root list.
  - Applied `.animate-list-item` with staggered `--i` delays across root settings folder rows and sub-folder card sections.
- **Tab & Overlay Transitions (`extension/src/popup/App.tsx`)**:
  - Wrapped Vault, Generator, and Settings screens in `.animate-screen-enter` containers keyed by active tab for buttery tab switching.
  - Applied `.animate-slide-up` to New Entry & Edit item slide-up overlays.
- **Vault & Generator Screen Polish (`extension/src/popup/VaultScreen.tsx`, `extension/src/popup/GeneratorScreen.tsx`, `extension/src/popup/UnlockScreen.tsx`)**:
  - Applied staggered `.animate-list-item` to Vault credentials list items.
  - Added `.animate-pop` to Copy button checkmarks across Vault items and password generator.
  - Applied `.animate-screen-enter` to the UnlockScreen container for smooth popup launch.
- **Verification**:
  - `npx tsc --noEmit` in `extension/`: 0 errors.
  - `npm run build` in `extension/`: 0 errors (webpack compiled clean).
  - Root `npx tsc --noEmit`: 0 errors.

### ✅ What Was Done (Phase 23: Browser Extension Settings Redesign & Segregation)
- **Mobile-Style Folder Architecture & Header Polish (`extension/src/popup/SettingsScreen.tsx`, `extension/src/popup/popup.css`)**:
  - Restored minimal, open user details header at top of root Settings: removed surrounding card box div and extra manage button, enlarged avatar to 48px, restored direct row layout with name, email, and external link arrow matching pre-redesign look.
  - Re-architected settings into a clean mobile-style folder layout eliminating the cramped side-rail.
  - Root Settings screen presents the minimal open user details row, followed by a grouped card with 4 mobile-style folder rows (`.mobile-settings-group`), a quick "Lock Vault Now" button, and the centered full wide VaultR logo branding hero with version specifications.
  - Folder rows:
    1. `🔑 Autofill & Integration` — Default manager, auto-submit, 2FA copy & shortcuts (`>`)
    2. `🛡️ Account Security` — Biometrics, quick PIN, auto-lock timeout & sessions (`>`)
    3. `🎨 Themes & Appearance` — Dark, Zinc Light, Midnight, window size & animations (`>`)
    4. `ℹ️ About VaultR & Resources` — Version specs, server connection & official guides (`>`)
  - Sub-folder view:
    - Sleek, minimal header bar (42px, `var(--bg)`): minimal 28x28px `ChevronLeft` back button, crisp centered title, and symmetrical 28px spacer balancing the title.
    - Removed redundant top navigation pills and in-page duplicate title headers.
    - Full-width content container giving each section the entire width and height of the popup without side-rail squeeze.
    - Grouped loose option toggles into sleek `.settings-card` containers with subtle hairline dividers (`.settings-row-divider`).
    - Enhanced option text styling: high-contrast labels (`font-size: 12.5px`, `font-weight: 500`, `var(--neutral-100)`) and readable subtitles (`var(--neutral-400)`).
- **Autofill Section with Default-ON Preferences**:
  - Configured all autofill toggles to default `true` using `res.key !== false` guard pattern.
  - Retained "Set as Default Password Manager" card with Edge-specific suppressions and settings deep-links.
  - Grouped "Suggest credentials", "Auto-submit form" (now default ON), "Auto-copy 2FA code", "Match base domain", "Prompt to save passwords" (default ON), and "Prompt to update passwords" (default ON) inside a contiguous card with dividers.
  - Grouped Keyboard Shortcuts card (`⌘/Ctrl + Shift + L` for autofill, `⌘/Ctrl + Shift + T` for TOTP copy).
- **Account Security Section Organization**:
  - Preserved biometric enrollment (Windows Hello / Touch ID) with hardware detection and password auth modal.
  - Preserved Quick PIN Unlock with length selection (4 or 6 digits) and full multi-step setup modal (`PinPad`).
  - Grouped Auto-lock timeout dropdown (5m, 15m, 30m, 1h, on browser close, on device logout, never) inside a clean card.
  - Preserved Passkeys & Hardware Security toggle.
  - Grouped Sessions & Devices accordion with real-time session listing, device badges, single revocation, and bulk sign-out dialog.
  - Grouped Change Master Password accordion with re-encryption worker integration.
  - Added prominent full-width "Lock Vault Now" danger button.
- **Themes & Appearance Section & New Light Theme (`extension/src/popup/popup.css`, `extension/src/popup/App.tsx`, `extension/src/popup/index.tsx`)**:
  - Added new **Zinc Light** theme (`html[data-theme="light"]`) with light background (`#fafafa`), crisp cards (`#ffffff`), zinc borders (`#e4e4e7`), and dark high-contrast typography (`#09090b`).
  - Added **Midnight** theme (`html[data-theme="midnight"]`) with deep slate tones (`#070a13`).
  - Created 3-card theme picker grid with live color preview swatches and active indicator badges.
  - Retained 4-option popup window sizing grid (Normal 380px, Wide 460px, Wider 540px, Extended 620px).
  - Grouped interface toggles ("Show suggestions badge on icon" and "Show animations") in a contiguous card with divider.
- **About Section with Wide Logo Branding**:
  - Built centered branding hero showcasing the full VaultR wide logo, tagline, edition badge, version pill, zero-knowledge verification badge, and build specification (`VAULTR_CRYPTO_SPEC.algorithm`).
  - Retained server connection URL input, save action, and "Open VaultR Web App" button.
  - Grouped official resource deep-links (Documentation, Changelog, Security, Privacy, Support).
- **Verification**:
  - `npx tsc --noEmit` in `extension/`: 0 errors.
  - `npm run build` in `extension/`: compiled production assets cleanly.
  - `npx tsc --noEmit` in root `d:\Projects\_vaultr`: 0 errors.

### ✅ What Was Done (Phase 22: Browser Extension Quick PIN Re-Unlock & Security Hardening)
- **Extension PIN Key Derivation & Verification Service (`extension/src/services/pin.ts`)**:
  - Implemented `setupPin()`, `verifyPinAndGetPassword()`, `isPinSet()`, `getPinLength()`, `getRemainingAttempts()`, `clearPin()`, and `checkStalePin()`.
  - Used PBKDF2 with 100,000 iterations (HMAC-SHA256) and fresh 16-byte random salt per enrollment (`crypto.getRandomValues`) to derive an AES-256-GCM wrapping key.
  - Encrypted master password using AES-256-GCM with unique 12-byte initialization vector, persisted securely into `chrome.storage.local`.
  - Implemented strict brute-force rate-limiting: maximum 5 attempts with persistent counter across extension reloads. On 5th failed attempt, automatically wipes all stored PIN credentials and forces master password re-authentication.
  - Implemented proactive remote master password change detection (`checkStalePin`): queries `/api/vault/profile` on unlock screen load and compares `lastPasswordChangedAt` against enrolled timestamp; preemptively clears stale PINs before user attempt.
- **Service Worker Security Seals & Session Invalidation (`extension/src/background/service-worker.ts`)**:
  - Extended `CHANGE_MASTER_PASSWORD` handler to automatically remove all PIN storage keys (`vaultr_pin_blob`, `vaultr_pin_enabled`, `vaultr_pin_failed_attempts`) alongside biometric blobs so changing master password never leaves obsolete PIN blobs.
  - Added PIN credentials wipe to `tryRestoreSession()` when the `/api/me` session check fails (remote device logout or revoked session).
- **Extension PinPad Keypad Component & Visual Styling (`extension/src/popup/PinPad.tsx`, `extension/src/popup/popup.css`)**:
  - Built responsive numeric keypad featuring 10 circular keys (1-9, 0) with numbers and letter subtitles (ABC, DEF, etc.).
  - Added Backspace key with clean SVG icon (auto-disabled when 0 digits entered).
  - Integrated coexisting Biometric unlock shortcut button (fingerprint icon) on bottom-left when Windows Hello / Touch ID is enrolled.
  - Added physical keyboard entry listener (`0`-`9`, `Backspace`) with scoped `keydown` lifecycle, modifier key bypassing, and event cleanup.
  - Added dot indicators (4 or 6 dots based on configuration) with filled glow, error red glow, and horizontal shake animation (`@keyframes pin-shake`).
  - Added hover and active press scaling micro-animations (`transform: scale(0.94)`).
- **Extension Unlock Screen Integration (`extension/src/popup/UnlockScreen.tsx`)**:
  - On mount, detects if PIN is set (`isPinSet()`) and sets initial mode to `"pin"`.
  - Proactively checks `checkStalePin(serverUrl)`; if password was changed on another device, clears PIN and informs user: *"Your master password was changed on another device. PIN unlock has been cleared — please enter your new master password."*
  - Handled decryption error fallback: if stored master password fails vault item decryption, automatically clears PIN and prompts for new master password.
  - Added re-entrancy prevention guard (`submittingPinRef`) to eliminate double-submit races on quick typing.
  - Added seamless switching between PIN mode and Master Password mode via *"Use Master Password instead"* and *"Use PIN Code instead"* actions.
- **Settings Screen PIN Configuration & Management (`extension/src/popup/SettingsScreen.tsx`)**:
  - Added "Quick PIN Unlock" card in the `SECURITY & TIMEOUTS` section with `Hash` icon, active status badge (`4-DIGIT ACTIVE` / `6-DIGIT ACTIVE`), and toggle switch.
  - Added "Change PIN →" button when active.
  - Built PIN Setup & Confirmation modal dialog:
    - Verifies active master password (from session storage or inline prompt if session expired).
    - Step 1: "Set Up Quick PIN" with 4/6 digit segmented pill length selector and live PinPad entry.
    - Step 2: "Confirm Your PIN" requiring matching confirmation before persisting.
  - Handled disable flow: turning off toggle removes PIN blob and resets counter with feedback notice.
  - Handled master password change synchronization: resets `pinEnabled` in state when user updates master password in Settings.
- **Verification**:
  - Extension TypeScript check: `npx tsc --noEmit` in `extension/` passed with 0 errors.
  - Extension Webpack production build: `npm run build` compiled cleanly with 0 errors.
  - Root project TypeScript check: `npx tsc --noEmit` in `d:\Projects\_vaultr` passed with 0 errors.

### ✅ What Was Done (Phase 21: Browser Extension Session Management & Device Revocation)
- **Sessions & Devices Management in Browser Extension (`extension/src/popup/SettingsScreen.tsx`)**:
  - Implemented `SessionData` interface, `relativeTime()`, and `formatDate()` helpers for session activity calculation.
  - Added collapsible "Sessions & Devices" card inside the `SECURITY & TIMEOUTS` section (above Change Master Password), with live session count indicator.
  - Implemented lazy loading: queries `GET /api/settings/sessions` on expand, with loading skeletons and inline refresh button (`RefreshCw`).
  - Integrated full badge hierarchy matching web and mobile:
    - `THIS DEVICE` (emerald badge) for current session
    - `MOBILE APP` (violet badge) for mobile clients
    - `MOBILE BROWSER` (amber badge) for mobile browsers
    - `DESKTOP WEB` (neutral badge) for desktop browsers
    - `BIOMETRICS` (emerald badge) for enrolled mobile biometric sessions
    - `WINDOWS HELLO` (indigo badge) for desktop sessions
  - Added device IP address (with `Globe` icon), relative last active time (with `Clock` icon), and creation date with city/country display.
  - Implemented individual session revocation (`DELETE /api/settings/sessions/:id`) with real-time UI item removal and per-item spinner.
  - Implemented bulk session revocation (`DELETE /api/settings/sessions`) with inline confirmation dialog to sign out all other devices at once.
- **Extension UI Polish & Browser Settings Deep Links (`extension/src/popup/SettingsScreen.tsx`, `extension/src/popup/VaultScreen.tsx`, `extension/src/popup/popup.css`)**:
  - Removed duplicate floating action button (`.fab`) from `VaultScreen.tsx` (the header already features a prominent `+ New` button).
  - Cleaned up unused `.fab` CSS rule from `popup.css`.
  - Updated Edge password & autofill settings URLs from deprecated `edge://settings/passwords` to `edge://settings/autofill/passwords/settings`.
  - Updated Chrome passkey settings URL to `chrome://password-manager/settings`.
  - Enhanced copied state tracking (`copiedKey`) so copying individual URLs displays isolated feedback per button.
- **Extension Window Size Configuration (`extension/src/popup/SettingsScreen.tsx`, `extension/src/popup/App.tsx`, `extension/src/popup/index.tsx`, `extension/src/popup/popup.css`, `extension/public/popup.html`)**:
  - Added new `DISPLAY & APPEARANCE` settings section with responsive segmented options: `Normal` (380×560), `Wide` (460×560), `Wider` (540×560), and `Extended` (620×600).
  - Increased height to 600px (Chromium's maximum permitted extension popup height) specifically for `Extended` mode to maximize screen real estate.
  - Implemented dynamic popup resizing via `applyPopupWidth()` modifying `document.documentElement` and `document.body` dimensions in real-time.
  - Persisted user selection to `chrome.storage.local` (`vaultr_popup_width`) with pre-render initialization in `index.tsx` to eliminate layout shift on subsequent opens.
  - Added `data-popup-width` attribute and matching CSS rules in `popup.css`.
- **Extension Icon Autofill Suggestion Counter & Settings Toggle (`extension/manifest.json`, `extension/src/background/service-worker.ts`, `extension/src/content-script/autofill.ts`, `extension/src/popup/SettingsScreen.tsx`)**:
  - Added `"tabs"` permission to `extension/manifest.json` enabling URL discovery on tab updates and active tab switching.
  - Implemented badge calculation in `service-worker.ts` with `getMatchingLoginsCount(url)` computing real-time matching login counts per domain.
  - Displayed tab-specific action badge: count (`1`, `2`, `99+`) with Vaultr blue background (`#2563eb`) and white text. Automatically hides when vault is locked, on internal browser URLs, when 0 logins match, or when toggled off.
  - Added real-time tab listeners: `chrome.tabs.onUpdated` and `chrome.tabs.onActivated` for seamless updates on navigation and tab switching.
  - Wired vault lifecycle synchronization: updates all tab badges on unlock / item save / item delete / password update, and clears all badges on lock.
  - Injected `PAGE_LOADED` notification in `autofill.ts` to trigger badge refresh as soon as a page finishes loading.
  - Added "Show suggestions badge on icon" toggle in Settings under `AUTOFILL & DOMAINS` (`vaultr_show_badge_count`, default `true`).
- **Extension Generator Colored Visuals & Scramble Animation (`extension/src/popup/CipherScrambleText.tsx`, `extension/src/popup/GeneratorScreen.tsx`, `extension/src/popup/NewEntryForm.tsx`)**:
  - Implemented `CipherScrambleText` with progressive decryption/scramble animation matching web and mobile apps (~22ms interval, left-to-right progressive unlocking with separator awareness).
  - Added rich colorized character syntax highlighting across both main generator and inline New Entry dialog:
    - Uppercase (Sky `#38bdf8`, weight 600)
    - Lowercase (Soft light gray `#e4e4e7`, weight 400)
    - Digits (Amber `#fbbf24`, weight 700)
    - Symbols (Rose `#fb7185`, weight 700)
    - Separators (Amber `#fbbf24`, weight 700)
    - PIN (Amber `#fbbf24`, weight 700 with `0.22em` tracking)
  - Integrated `CipherScrambleText` into `NewEntryForm.tsx`'s `PasswordGen` widget, replacing legacy monotone green text with full character colorization, scramble animation, segmented strength bar, regenerate spin transition, and copy feedback.
  - Added segmented strength gauge (4 pill bars with entropy bits, label, and crack time).
  - Added real-time character breakdown pills (counts of upper, lower, digits, symbols with colored indicators).
  - Added color legend bar explaining character classes with sample tokens.
  - Added generator mode switching: `Password` (random), `Passphrase` (EFF wordlist), and `PIN` (numeric).
  - Added smooth 360-degree rotation animation for the regenerate button and `Ctrl+G` / `Cmd+G` keyboard shortcut.
- **Verification**:
  - Extension TypeScript check: `npx tsc --noEmit` in `extension/` passed with 0 errors.
  - Extension Webpack production build: `npm run build` compiled cleanly with 0 errors.
  - Root project TypeScript check: `npx tsc --noEmit` passed with 0 errors.

### ✅ What Was Done (Phase 20: Fix Mobile Stale Biometrics on Master Password Change)
- **Root Cause Resolution**:
  - Identified two-layer issue where remote password changes on Web/Extension updated `userProfiles.lastPasswordChangedAt`, but mobile never queried `/api/vault/profile` during biometric unlock or session synchronization.
  - When biometric unlocked with stale password, `unlock()`'s catch block treated failed server item fetch as "offline mode", unlocking stale local cache and causing subsequent network/sync calls to report misleading "couldn't connect to server" error.
- **Biometric Timestamp Association (`mobile/src/services/biometrics.ts`)**:
  - Added `LAST_PW_CHANGED_KEY = "vaultr_last_pw_changed_at"`.
  - Added `getStoredPasswordChangedAt()`, `setStoredPasswordChangedAt()`, and `clearStoredPasswordChangedAt()`.
  - Updated `enrollBiometricPassword(masterPassword, lastPasswordChangedAt?)`, `updateBiometricPassword(newPassword, newTimestamp?)`, and `clearBiometricPassword()` to keep hardware SecureStore timestamps in sync with biometric credentials.
- **Stale Detection & Cache Invalidation in VaultStore (`mobile/src/store/vaultStore.ts`)**:
  - Added `lastPasswordChangedAt: string | null` to `VaultState` and initial store state.
  - Augmented `syncUserProfile()` to query `/api/vault/profile` and cache `lastPasswordChangedAt`.
  - Updated `unlock()` with `isBiometricUnlock?: boolean`:
    - On biometric unlock, probes `/api/vault/profile` and compares `serverChangedAt` with `storedChangedAt`.
    - If stale, immediately wipes biometric credential (`clearBiometricPassword()`), purges stale offline cache (`clearCachedVaultItems()`), wipes autofill store (`clearAutofillCredentials()`), and raises `STALE_BIOMETRIC`.
    - In `decrypt()` validation, if biometric credential fails item decryption, proactively clears biometrics and throws `STALE_BIOMETRIC` to prevent infinite failure loops.
    - Updated `signOutAccount()` to clear stored timestamps and reset `lastPasswordChangedAt`.
- **Unlock Screen UX & Re-Enrollment Flow (`mobile/src/screens/UnlockScreen.tsx`)**:
  - Added `hadBiometricsBeforeStale` state.
  - When `STALE_BIOMETRIC` is intercepted: disables biometric button, switches unlock mode to password, presents clear explanation modal explaining the master password changed on another device.
  - After successful master password unlock, displays an alert allowing one-tap biometric re-enrollment with the new master password.
- **Mobile Password Change Server Sync (`mobile/src/screens/settings/AccountSettingsScreen.tsx`, `SecuritySettingsScreen.tsx`)**:
  - Updated `AccountSettingsScreen.tsx`'s `handleMasterPasswordChange` to upload re-encrypted items via `reencryptAllItems()`, push `lastPasswordChangedAt` to `/api/vault/profile`, and store the updated timestamp in biometric storage.
  - Updated `SecuritySettingsScreen.tsx`'s biometric enrollment toggle to capture and store current `lastPasswordChangedAt`.
- **Verification**:
  - Mobile TypeScript check (`npx tsc --noEmit` in `mobile`) passed with 0 errors.
  - Root TypeScript check (`npx tsc --noEmit`) passed with 0 errors.
  - Extension TypeScript check (`npx tsc --noEmit` in `extension`) passed with 0 errors.

### ✅ What Was Done (Phase 19: Change Master Password in Browser Extension)
- **Service Worker Master Password Re-Encryption Handler (`extension/src/background/service-worker.ts`)**:
  - Implemented `CHANGE_MASTER_PASSWORD` message handler:
    - Derives old AES-GCM key via PBKDF2 (`deriveKey(oldPassword, state.userId)`).
    - Verifies old key by attempting decryption against active/trash vault items (rejecting incorrect passwords before modifying state).
    - Derives new key (`deriveKey(newPassword, state.userId)`).
    - Atomically re-encrypts all vault item blobs (both active and trash) client-side.
    - Submits batch re-encryption to backend via `api.reencryptItems()`.
    - Updates local in-memory session and `chrome.storage.session` with new master password.
    - Decrypts all items to refresh memory caches (`state.decryptedItemsCache`, `item.unencryptedPayload`).
    - Clears stale biometric credentials (`vaultr_biometric_enrolled`, `vaultr_biometric_blob`) to ensure old biometric wrappers don't attempt invalid decrypts.
    - Updates `lastPasswordChangedAt` timestamp on the server profile (`/api/vault/profile`).
- **Settings Screen Master Password UI (`extension/src/popup/SettingsScreen.tsx`, `extension/src/popup/popup.css`)**:
  - Added collapsible "Change Master Password" card in the `SECURITY & TIMEOUTS` section.
  - Implemented `PasswordField` component with show/hide password toggle (`Eye` / `EyeOff`) and monospace typography.
  - Added validation checks (all fields required, new passwords match, minimum 8 characters, differs from current).
  - Provided live status feedback: spinner with "Re-encrypting…", error banner, and success confirmation showing count of re-encrypted items.
  - Added keyframe spin animations and `.spinner` / `.animate-spin` utilities to `popup.css`.
- **Verification**:
  - Unit test suite (`test_change_master_password.ts`) verified: key derivation, wrong password rejection, correct password re-encryption, 100% plaintext roundtrip accuracy, and failure of old key to decrypt new blobs.
  - Root TypeScript check: `npx tsc --noEmit` passed with 0 errors.
  - Extension Webpack build: `npm run build --prefix extension` compiled cleanly with 0 errors.

### ✅ What Was Done (Phase 18: Windows Hello / Edge Passkey Fix & In-Page Autofill Suggestions)
- **Resolved Microsoft Edge Passkey Conflict & Windows Hello Blocking**:
  - `extension/src/background/service-worker.ts`:
    - Added `isMicrosoftEdge()` detection.
    - Stopped disabling `passwordSavingEnabled` on Microsoft Edge, which was previously disabling Microsoft Wallet and triggering Edge's *"To create a passkey, turn on Microsoft Password Manager"* block.
    - Restored/cleared `passwordSavingEnabled` on Edge while preserving safe browser autofill suppression (`autofillAddressEnabled`, `autofillCreditCardEnabled`).
  - `extension/src/popup/SettingsScreen.tsx`:
    - Updated "Make VaultR Default Password Manager" card to detect Microsoft Edge and show tailored guidance.
    - Provided one-click link/copy button for `edge://settings/passwords` so users can turn off "Offer to save passwords" in Edge without disabling Edge's passkey subsystem.
- **Robust WebAuthn RP Entity for Platform Biometric Unlock (`packages/core/src/webauthn.ts`)**:
  - Removed hardcoded fallback `"vaultr.local"` in `enrollBiometricUnlock`.
  - Omitted `rp.id` in extension contexts per W3C WebAuthn Level 3 specification so the browser defaults to the extension origin host without throwing `SecurityError`.
- **In-Page Autofill Dropdown Matched Domain Display**:
  - `extension/src/background/service-worker.ts`:
    - Added `matchedDomain` to `MatchedLogin` interface.
    - Tracked `bestMatchedDomain` during multi-candidate scoring in `getLoginsForDomain()`.
    - Passed `matchedDomain` in `GET_LOGINS_FOR_DOMAIN` response payload.
  - `extension/src/content-script/autofill.ts`:
    - Added `matchedDomain` to `AutofillCredential` interface.
    - Added `.name-row` and `.domain-tag` styling to in-page dropdown CSS.
    - Rendered the matched domain/subdomain tag alongside the item name in the dropdown below input fields so users can see which domain matched when an item has multiple URLs.
- **Verification**:
  - All domain matching tests passed 100% (`test_domain_matching.ts`).
  - Root TypeScript check: `npx tsc --noEmit` passed with 0 errors.
  - Webpack production build: `npm run build --prefix extension` succeeded cleanly with 0 errors.

### ✅ What Was Done (Phase 17: Extension Domain Matching & Settings Toggle Button Fix)
- **Multi-Domain & Multi-URL Normalization in `@vaultr/core` (`packages/core/src/domain.ts`)**:
  - Enhanced `extractDomainHost()`:
    - Fixed scheme filtering bug where `isInternalBrowserHost()` was evaluated prematurely before scheme stripping.
    - Stripped ports (`:3000`, `:8080`), paths (`/dir`), query parameters, hashes, user auth (`user:pass@`), `www.` prefixes, and trailing dots.
  - Implemented `splitCandidateUrlsOrDomains(input)` with recursive flattening (`input.flat(Infinity)`) to parse comma-, semicolon-, newline-, and space-delimited domains or URLs.
  - Implemented `extractItemCandidateUrls(item, decrypted)` collecting all domain and URL fields across `item.domain`, `item.url`, `item.urls`, `item.unencryptedPayload` (`domain`, `domains`, `url`, `urls`), and decrypted payloads.
  - Updated `calculateDomainMatchScore(candidateUrlOrDomain, currentHostOrUrl, allowBaseDomain)`:
    - When `allowBaseDomain` is ON (default): matches exact host (score 3), root domain (score 2), and sibling subdomains (score 1) across different ports, paths, and protocols.
    - When `allowBaseDomain` is OFF: matches only exact host/subdomain (score 3); sibling subdomains and root domains return score 0.
- **Fixed Settings Screen Toggle Button & Layout (`extension/src/popup/popup.css`, `extension/src/popup/SettingsScreen.tsx`)**:
  - `popup.css`: Added `display: inline-block; flex-shrink: 0; min-width: 38px;` to `.toggle`. Added `.settings-row > div:first-child { flex: 1; min-width: 0; }` to prevent flexbox from squashing switches.
  - `SettingsScreen.tsx`: Renamed "Match subdomains" setting to "Match base domain" with description "Suggest credentials across all subdomains and paths of the base domain (e.g. login.example.com and example.com)". Added explicit flex constraints.
- **Real-Time Extension Domain Matching Synchronization**:
  - `extension/src/popup/VaultScreen.tsx`:
    - Updated `matchedItems` to use `extractItemCandidateUrls(i)`.
    - Added `chrome.storage.onChanged` listener on `vaultr_subdomain_matching` so toggling in Settings immediately updates vault suggestions.
  - `extension/src/background/service-worker.ts`:
    - Updated `getLoginsForDomain()` to use `extractItemCandidateUrls(item, decrypted)`.
  - `extension/src/content-script/autofill.ts`:
    - Ensured `getDomain()` provides robust host fallbacks (`window.location.hostname || window.location.host || window.location.href`).
- **Verification**:
  - Automated unit test suite (`test_domain_matching.ts`) passed 100% of assertions (ports, paths, protocols, multi-domain lists, base domain ON vs OFF).
  - Root TypeScript check: `npx tsc --noEmit` passed with 0 errors.
  - Extension build: `npm run build --prefix extension` compiled cleanly in webpack with 0 errors.

### ✅ What Was Done (Phase 16: Extension Brand Logo & Email/Username Subtitle Fix)
- **Resolved Extension Brand Logo Not Showing in Suggestions Header**:
  - `extension/src/content-script/autofill.ts`: Fixed logo asset path from nonexistent `brand/logo-dark.png` to `brand/vaultr-full-dark-transparent.png`. Added `onerror` handler falling back gracefully to styled "VAULTR" typography if the image fails to load.
  - `extension/webpack.config.js`: Added CopyWebpackPlugin alias copying `vaultr-full-dark-transparent.png` to `brand/logo-dark.png` as a fail-safe fallback.
  - `extension/src/background/service-worker.ts`: Added `domain` and `url` to `MatchedLogin` interface and `getLoginsForDomain` mapper so matching credential items can reliably resolve their brand/favicon icons.
- **Fixed Item Subtitle Showing URL Instead of Email/Username Upon Open**:
  - `extension/src/background/service-worker.ts`:
    - Implemented `decryptAllItems()` to decrypt vault items on unlock, session restoration, and `GET_ITEMS`, populating `item.unencryptedPayload` and `state.decryptedItemsCache`.
    - Maintained `unencryptedPayload` across `SAVE_ITEM`, `SAVE_LOGIN`, `UPDATE_ITEM`, and `UPDATE_LOGIN_PASSWORD`.
  - `extension/src/popup/VaultScreen.tsx`:
    - Updated `ItemRow` to initialize `decrypted` with `item.unencryptedPayload || null`.
    - Strictly enforced that login items display `payload?.username || payload?.email || ""` — never falling back to `item.domain` (the URL).
    - Updated `getItemIcon` to resolve candidate URLs and domains from `payload` (`unencryptedPayload` / `decrypted`).
    - Added active tab domain favicon to match-banner label.
    - Added username and email to vault search query filtering.
- **Verification**:
  - Root TypeScript check: `npx tsc --noEmit` passed with 0 errors.
  - Extension Webpack build: `npm run build` compiled cleanly into `extension/dist/` without errors.

### ✅ What Was Done (Phase 15: Android Credential Manager Passkey Integration Fix)
- **Resolved Android Falling Back to Google Default Passkeys**:
  - **Diagnosed Root Causes in Android Native Layer**:
    - `VaultrCredentialProviderService.kt`: In `onBeginGetCredential()`, candidate passkeys were queried from `AutofillCredentialStore` but never added to `BeginGetCredentialResponse.Builder` (only logged via `Log.d`). Because 0 candidates were returned to Android OS, Credential Manager had no VaultR entries and fell back to Google Password Manager.
    - `AutofillCredentialStore.kt`: In `initialize(context)`, `isVaultLockedInternal()` evaluated `cachedItems.isEmpty()` before reading credentials from `SharedPreferences`. On cold service invocations, this immediately called `clear(context)`, wiping all synced credentials from `SharedPreferences`.
    - Missing Assertion Activity: No Activity was registered to receive the mutable `PendingIntent` from the Credential Manager bottom sheet to execute ECDSA P-256 assertion signing and return `GetCredentialResponse(PublicKeyCredential)`.
  - **Native Implementation (`mobile/android/app/src/main/java/com/vaultr/mobile/autofill/`)**:
    - `AutofillCredentialStore.kt`:
      - Rewrote `initialize(context)` to load `KEY_CREDENTIALS` into memory before performing auto-lock timeout checks.
      - Refactored `isVaultLockedInternal()` to evaluate lock status using `lastUnlockedAt` and `autoLockTimeoutMs`.
      - Enhanced `findPasskeys(rpId)` with package mapping, subdomain matching, and URL candidate inspection.
      - Implemented `updatePasskeySignCount(credentialId, newCount, context)` with persistent write-back to SharedPreferences.
    - `PasskeyAuthActivity.kt` (New):
      - Implemented transparent assertion activity handling `ACTION_PASSKEY_AUTH` and `ACTION_PASSWORD_AUTH`.
      - Extracted `ProviderGetCredentialRequest`, `GetPublicKeyCredentialOption`, `clientDataHash`, and WebAuthn parameters.
      - Generated standard 37-byte `authenticatorData` with flags (UP, UV, BE, BS) and sign count.
      - Signed assertion with ECDSA P-256 (`SHA256withECDSA`) using PKCS#8 private key (supporting standard PKCS#8 DER, raw 32-byte scalars, and PEM).
      - Returned `GetCredentialResponse(PublicKeyCredential)` via `PendingIntentHandler.setGetCredentialResponse(...)`.
    - `VaultrCredentialProviderService.kt`:
      - Migrated to `androidx.credentials.provider.CredentialProviderService`.
      - In `onBeginGetCredentialRequest`, registered `PublicKeyCredentialEntry` and `PasswordCredentialEntry` candidates using their respective builders with mutable PendingIntents pointing to `PasskeyAuthActivity`.
      - Provided `AuthenticationAction` ("Unlock VaultR") when vault is locked.
    - `AndroidManifest.xml`:
      - Registered `PasskeyAuthActivity` with `@android:style/Theme.Translucent.NoTitleBar`, `android:taskAffinity=""`, `android:excludeFromRecents="true"`, and `android:exported="true"`.
- **Verification**:
  - `mobile` TypeScript check: `npx tsc --noEmit` passed with 0 errors.
  - Root TypeScript check: `npx tsc --noEmit` passed with 0 errors.
  - Release APK Compilation: `.\gradlew.bat assembleRelease` built cleanly (`BUILD SUCCESSFUL in 4m 12s`), generating `vaultr-v0.2.10-release.apk` (146.7 MB).
  - Deployed to device: Installed onto physical Android 16 device (`192.168.1.41:42251`) via wireless ADB (`Success`).
  - Configured secure system settings:
    - `credential_service`: `com.vaultr.mobile/.autofill.VaultrCredentialProviderService`
    - `credential_service_primary`: `com.vaultr.mobile/.autofill.VaultrCredentialProviderService`
    - `autofill_service`: `com.vaultr.mobile/.autofill.VaultrAutofillService`

### ✅ What Was Done (Phase 14: Non-Credit Card Preview Cards Background Glitch Fix on Mobile)
- **Eliminated Background & Border Rendering Glitches in Non-Credit Card Preview Cards (`mobile/src/components/ItemPreviewCard.tsx`)**:
  - **Zero Touch on Payment Cards**:
    - Completely untouched `CreditCardVisual`, `CreditCardBackVisual`, `CardBackgroundSurface`, brand logos, and payment card styling to preserve perfect credit card rendering.
  - **Resolved Android Skia Rendering Quirks on Non-Card Previews**:
    - `LoginKeycardVisual`:
      - Replaced unclipped percentage `<Rect>` with standard `viewBox="0 0 320 200" preserveAspectRatio="none"` SVG architecture matching `CardBackgroundSurface`.
      - Replaced View-level ambient glow with negative coordinates (`top: -24, right: -24`) that caused hardware clipping glitches with an SVG `<RadialGradient>` strictly constrained via `<ClipPath id="loginCardClip">`.
      - Removed View-level border to eliminate double-border aliasing moiré against the rounded SVG card.
    - `NotePaperVisual`:
      - Replaced unclipped square SVG header bar with a 5px high rect cleanly clipped by `<ClipPath id="noteCardClip">` with `rx={16} ry={16}`, eliminating the dog-eared corner clipping artifacts.
      - Integrated subtle SVG confidential letter watermark and crisp inset border.
    - `AddressLabelVisual`:
      - Removed `borderStyle: "dashed"` from the React Native View container with `borderRadius`, eliminating a known Android Skia bug where dashed borders draw glitch lines cutting across the background.
      - Migrated dashed rounded border directly to hardware-accelerated SVG (`<Rect strokeDasharray="6,4" rx={15} ry={15} ... />`).
      - Added decorative postal route lines with `<ClipPath id="addrCardClip">`.
    - `ProfileBadgeVisual`:
      - Replaced unclipped square left accent bar with `<Rect width={4} clipPath="url(#profileCardClip)" />` so the accent bar smoothly hugs the left 16px corner curves.
      - Added security emblem vector watermark and crisp inset border.
    - **Solid Surface Foundations**:
      - Replaced `backgroundColor: "transparent"` with matching solid dark background colors on all container styles (`#0d0d10`, `#111113`, `#0d0e12`, `#07070a`) to prevent subpixel bleed during 3D tilt animations.
- **Verification**:
  - `mobile` TypeScript check: `npx tsc --noEmit` passed with 0 errors.
  - Root TypeScript check: `npx tsc --noEmit` passed with 0 errors.
  - Extension and Core type checks: passed with 0 errors.
  - Native Release APK Compilation: `.\gradlew.bat assembleRelease` built successfully (`BUILD SUCCESSFUL in 3m 35s`, 93 tasks executed), generating standalone `vaultr-v0.2.10-release.apk` (146.7 MB).

### ✅ What Was Done (Phase 13: Multi-URL Domain Matching, IP:Port Normalization & Subdomain Matching Option)
- **Enhanced Domain Matching Across Ecosystem (`packages/core/src/domain.ts`)**:
  - Added `isIpAddress()` and updated `extractDomainHost()` to strip ports from IP addresses (e.g. `192.168.1.100:8080` -> `192.168.1.100`).
  - Added `getBaseRootDomain()` supporting 2-part ccTLDs (`.co.uk`, `.com.au`) and returning raw IP for IP addresses.
  - Implemented `calculateDomainMatchScore()` supporting exact match, subdomain match, and base root domain match.
- **Service Worker & Popup Autofill Synchronization (`extension/src/background/service-worker.ts`, `extension/src/popup/VaultScreen.tsx`)**:
  - Scanned all candidate URLs for vault items (`item.domain`, `decrypted.url`, `decrypted.urls[]`).
  - Integrated `vaultr_subdomain_matching` setting allowing users to toggle suggestions for subdomains (e.g. suggesting `abc.example.com` credentials on `example.com` and vice versa).
- **Settings Toggle (`extension/src/popup/SettingsScreen.tsx`)**:
  - Added "Match subdomains" toggle under Browser Integration & Autofill.
- **Verification**:
  - TypeScript check: 0 errors across extension, core, and root.
  - Webpack production build: compiled cleanly.

### ✅ What Was Done (Phase 12: Bitwarden Passkey Import Safeguards & Clear In-Page Failure Feedback)
- **Resolved Cryptographic Mismatch on Bitwarden-Imported Passkeys**:
  - **Root Cause Discovered**:
    - In Bitwarden JSON exports, `fido2Credentials` contains `"keyType": "public-key"` and `"keyValue": "<base64>"`. This is the **Public Key**, NOT the private key! Bitwarden deliberately excludes private keys in unencrypted exports to prevent leaking raw cryptographic secrets in cleartext files.
    - Previously, `importer.ts` mapped `passkeyPrivateKey: fido2.keyValue`. When used, `crypto.subtle.importKey("pkcs8", ...)` failed with `Invalid keyData` because a public key cannot be imported as a private signing key.
  - **Core Importer Safeguard (`packages/core/src/importer.ts`)**:
    - Prevented treating Bitwarden `keyValue` with `keyType: "public-key"` as `passkeyPrivateKey`.
  - **Service Worker Guard (`extension/src/background/service-worker.ts`)**:
    - Ensured `GET_PASSKEYS_FOR_RP` strictly requires `passkeyPrivateKey` so items lacking private keys are not offered as functional authenticators.
    - Provided descriptive error in `WEBAUTHN_GET` catch block explaining that the imported passkey lacks private key material and must be re-enrolled.
  - **In-Page Feedback (`extension/src/content-script/autofill.ts`)**:
    - Added error toast with `showInPageToast` on assertion failure so users immediately see why authentication was rejected rather than falling into silent failure.
- **Verification**:
  - TypeScript check: 0 errors across extension and root.
  - Webpack production build: compiled cleanly.

### ✅ What Was Done (Phase 11: Direct In-Page Passkey Sign-In & Windows Hello Suppression)
- **Resolved Windows Hello Modal Spawning After VaultR Passkey Selection**:
  - **Root Cause**:
    - When user clicked "Sign In" on VaultR's prompt, `autofill.ts` dispatched `payload` without explicit `selectedItemId` or `selectedCredentialId`.
    - In `service-worker.ts`, `WEBAUTHN_GET` compared `c.id === p.passkeyCredentialId` with strict string equality without normalizing Base64 vs Base64URL padding differences (`=` vs no padding, `-` vs `+`, `_` vs `/`). When it failed to match, it returned `{ handled: false, error: "No matching passkey found" }`.
    - In `webauthn-page.ts`, `interceptedGet` fell through to `return originalGet(options)`, which triggered Chromium's native WebAuthn subsystem and launched Windows Hello (`webauthn.dll`).
  - **Extension Content Script (`extension/src/content-script/autofill.ts`)**:
    - Updated `onConfirm` for passkey assertion to forward `selectedItemId: passkey.id` and `selectedCredentialId: passkey.credentialId` directly to `WEBAUTHN_GET`.
    - Dispatched `userConfirmed: true` flag back to `webauthn-page.ts`.
    - Set `userCancelled: true` flag when the user explicitly clicks "Use Browser" or dismisses the prompt.
    - Forwarded `allowCredentials` to `GET_PASSKEYS_FOR_RP` to allow candidate matching.
  - **Background Service Worker (`extension/src/background/service-worker.ts`)**:
    - Implemented `normalizeCredentialId()` to strip trailing padding (`=`) and harmonize Base64URL and Base64 characters (`-` → `+`, `_` → `/`).
    - In `WEBAUTHN_GET`, prioritized `payload.selectedItemId` directly, completely avoiding any search mismatch.
    - Added fallback to match candidate passkeys for the domain/RP if `allowCredentials` had differing formats.
    - Scoped `signPasskeyAssertion` to `payload.rpId || matchedPayload.passkeyRpId || rpId`.
    - In `GET_PASSKEYS_FOR_RP`, used `normalizeCredentialId()` and provided fallback to RP candidates.
  - **WebAuthn Page Context Interceptor (`extension/src/content-script/webauthn-page.ts`)**:
    - Added `userConfirmed` guard in both `interceptedGet` and `interceptedCreate`: if the user confirmed VaultR's prompt, NEVER invoke `originalGet(options)` or `originalCreate(options)`. If an error occurs, throws `DOMException("NotAllowedError")`.
    - Only invokes `originalGet(options)` if the vault is locked/disabled, or if `userCancelled: true` (user explicitly clicked "Use Browser").
    - Added `toJSON()` implementation on synthetic `PublicKeyCredential` for both assertion and attestation to prevent Blink WebIDL `TypeError: Illegal invocation` with libraries like `@simplewebauthn/browser` and `webauthn-json`.
    - Guarded `base64UrlToBuffer` against null/undefined/empty string inputs (`if (!str) return new ArrayBuffer(0)`).
- **Verification**:
  - Extension TypeScript check (`npx tsc --noEmit` in `extension/`): 0 errors.
  - Production Webpack build: compiled successfully with code 0.

### ✅ What Was Done (Phase 10: Scrollable & Boundary-Aware In-Page Autofill Suggestions)
- **Autofill Suggestions Dropdown Overhaul (`extension/src/content-script/autofill.ts`)**:
  - **Scrollable `.items-list` Container**:
    - Replaced direct container appending with a dedicated `.items-list` flex column container featuring `overflow-y: auto`, `overscroll-behavior: contain`, and dynamic `max-height`.
    - Integrated sleek VaultR dark scrollbar with thin track, rounded pill thumb (`rgba(255, 255, 255, 0.2)`), and hover state (`rgba(255, 255, 255, 0.38)`).
    - Preserved branding header (`VAULTR` logo/text + match counter badge) pinned at the top while list items scroll smoothly beneath it.
  - **Viewport Collision & Boundary Detection (`getDropdownPosition`)**:
    - Calculates available space below (`window.innerHeight - rect.bottom`) vs space above (`rect.top`).
    - Flips dropdown to render **above** the input field if bottom screen clearance is insufficient (<200px or less than estimated height).
    - Clamps horizontal position (`left`) within screen boundaries (`12px` to `viewportWidth - width - 12px`), preventing edge cutoffs.
    - Dynamically bounds `maxHeight` so dropdown never shoots outside the visible browser content area.
  - **Scroll & Reposition Optimization**:
    - Guarded `repositionDropdown` against scroll events originating inside `.items-list` itself to eliminate jitter during user scrolling.
    - Applied identical boundary detection and scrollable list container to OTP / 2FA dropdown (`showOtpDropdown`).
- **Verification**:
  - Extension TypeScript check (`npx tsc --noEmit`): 0 errors.
  - Webpack production build: compiled successfully with code 0.

### ✅ What Was Done (Phase 9: Extension Passkey Interceptor & W3C/FIDO2 Prototype Conformance)
- **Resolved Passkey Interception & Execution Failures in Browser Extension**:
  - **CSP & Injection Bypass via MV3 `"world": "MAIN"` (`extension/manifest.json`)**:
    - Discovered that dynamic DOM script injection (`document.createElement('script')` with `s.src = chrome.runtime.getURL('webauthn-page.js')`) at `document_idle` was blocked by Content Security Policy (`script-src 'self'`) on modern authentication websites (GitHub, Google, Passkeys.io, WebAuthn.io).
    - Added `webauthn-page.js` to `manifest.json` `content_scripts` with `"world": "MAIN"` and `"run_at": "document_start"`, allowing the interceptor to execute natively in the webpage's JavaScript execution context before any page scripts run, completely bypassing page CSP without `<script>` tag injection.
    - Removed obsolete dynamic DOM script injection from `extension/src/content-script/autofill.ts`.
  - **Platform Authenticator Discovery Overrides (`extension/src/content-script/webauthn-page.ts`)**:
    - Overrode `window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = async () => true;` so relying parties detect VaultR as an active platform passkey authenticator and render passkey options.
    - Overrode `PublicKeyCredential.isConditionalMediationAvailable = async () => true;` and `getClientCapabilities = async () => (...)`.
    - Overrode both `CredentialsContainer.prototype.create`/`get` and `navigator.credentials.create`/`get` to ensure any calling convention triggers VaultR.
  - **W3C/WebAuthn Prototype Chain Conformance (`webauthn-page.ts`)**:
    - Replaced plain object literals with standard prototype chains: `Object.create(PublicKeyCredential.prototype)` and `Object.create(AuthenticatorAttestationResponse.prototype)` / `AuthenticatorAssertionResponse.prototype`.
    - Passed `credential instanceof PublicKeyCredential` and `response instanceof AuthenticatorAttestationResponse` / `AuthenticatorAssertionResponse` checks enforced by `@simplewebauthn/browser` and `@github/webauthn-json`.
  - **FIDO2 Attestation Object & CBOR `attStmt: {}` Fix (`packages/core/src/webauthn.ts`)**:
    - Fixed critical CBOR encoding bug in `encodeAttestationObjectNone`: added canonical `attStmt: {}` map (`0xa0`) with map header `0xa3`. Previous 2-key encoding caused WebAuthn servers to reject registrations with "missing attStmt".
    - Exported authentic `authenticatorData` and `publicKeySpki` from `createPasskeyCredential`.
    - Provided real `authenticatorData` in `AuthenticatorAttestationResponse.getAuthenticatorData()` and DER SPKI buffer in `getPublicKey()`.
  - **Service Worker & Bridge Robustness (`service-worker.ts`, `autofill.ts`)**:
    - Provided fallback effective `rpId` from origin hostname if `payload.rp?.id` is omitted.
    - Exported `authenticatorData` and `publicKey` in `WEBAUTHN_CREATE` response.
    - Handled runtime disconnect errors and non-blocking timeout parameters dynamically.
- **Verification**:
  - Extension TypeScript check (`npx tsc --noEmit`): 0 errors.
  - Root TypeScript check (`npx tsc --noEmit`): 0 errors.
  - Production Webpack build: compiled successfully with code 0.

- **Core Package Data Contracts (`packages/core`)**:
  - Extended `VaultItem` and `DecryptedLoginPayload` with 9 standard passkey fields (`isPasskey`, `passkeyRpId`, `passkeyCredentialId`, `passkeyUserHandle`, `passkeyPrivateKey`, `passkeySignCount`, `passkeyTransports`, `passkeyCreatedAt`, `passkeyLastUsedAt`).
  - Extended Bitwarden JSON importer to extract `fido2Credentials[0]` into login passkey fields.
  - Added CSV passkey column and `PASSKEY:` note extraction in `importer.ts`.
  - Normalized `isPasskey: Boolean(item.isPasskey || item.tags?.includes("passkey"))` across `api-client.ts` (`getItems`, `createItem`, `updateItem`).
- **Web Vault Experience (`src/app/vault/page.tsx`, `src/components/vault/NewEntryDialog.tsx`, `src/context/VaultContext.tsx`)**:
  - Added amber `🔑 Passkey` badge chips next to 2FA badges in both grid and list views.
  - Added sub-filter pills (`All Logins`, `Passkeys`, `2FA / TOTP`, `Favorites`) when filtering login items.
  - Added Passkey Credential details section (RP ID, Credential ID, User Handle, Sign Count, Created Date).
  - Added Link/Unlink passkey dialog and field management in `NewEntryDialog`.
  - Ensured passkey payload fields and `"passkey"` tag are preserved upon saving and editing.
- **Mobile Experience (`mobile/`)**:
  - `ItemPreviewCard.tsx`: Added amber `🔑 PASSKEY` badge tag to `LoginKeycardVisual` header.
  - `VaultFilteredScreen.tsx`: Added amber `Passkey` badge chip alongside 2FA in item rows.
  - `ItemDetailScreen.tsx`: Added `PASSKEY CREDENTIAL` section showing RP ID, Credential ID, User Handle, and Created Date.
  - `ItemFormScreen.tsx`: Added passkey state persistence, passkey info card, and unlink button.
  - All TypeScript suites (`packages/core`, root Next.js, `mobile`, `extension`) pass with zero errors.

### ✅ What Was Done (Phase 2: Mobile PIN Fast Re-Unlock)
- **PIN Authentication Service (`mobile/src/services/pin.ts`)**:
  - Implemented local hardware-encrypted PIN authentication using PBKDF2 key derivation and AES-256-GCM cipher.
  - Generates a unique 16-byte cryptographic salt and encrypts master password into `SecureStore`.
  - Enforced strict rate-limiting and brute-force lockout: tracks failed attempts, auto-wipes PIN credentials after 5 failed attempts, and forces master password re-authentication.
- **Tactile PinPad Component (`mobile/src/components/PinPad.tsx`)**:
  - Built tactile numeric keypad with haptic feedback vibrations and responsive button states.
  - Implemented animated dot indicator row with error state and shake animation (`react-native-reanimated`).
  - Integrated biometric shortcut key for instant fingerprint authentication alongside numeric input.
- **Unlock Experience Integration (`mobile/src/screens/UnlockScreen.tsx`)**:
  - Added seamless mode switching between Quick PIN, Master Password, and In-Display Biometrics.
  - Auto-defaults to PIN unlock when enrolled, with smooth transition links to full master password.
- **Security Settings Integration (`mobile/src/screens/settings/SecuritySettingsScreen.tsx`)**:
  - Added Quick PIN Unlock toggle card with enrollment, change PIN modal, and confirmation before disabling.

### ✅ What Was Done (Phase 2b & Phase 3: Extension Biometrics, WebAuthn Passkey Provider & Session Badges)
- **FIDO2 / WebAuthn Cryptography Suite (`packages/core/src/webauthn.ts`)**:
  - Built zero-dependency FIDO2 cryptography suite using WebCrypto (`SubtleCrypto`).
  - Implemented standard COSE Key serialization for ECDSA P-256 (ES256), CBOR attestation object serializer (`fmt: "none"`), and DER signature encoder (`p1363ToDer`).
  - Built WebAuthn platform authenticator biometric re-unlock (`isPlatformAuthenticatorAvailable`, `enrollBiometricUnlock`, `unlockWithBiometrics`) for Windows Hello and Touch ID.
- **Browser Extension Passkey Provider (`extension/`)**:
  - `webauthn-page.ts`: MAIN world page script intercepting `navigator.credentials.create` and `navigator.credentials.get`, relaying WebAuthn calls via `window.postMessage`.
  - `autofill.ts`: Embedded isolated Shadow DOM passkey approval prompt (*"Save Passkey to VaultR"* / *"Sign In with Passkey"*).
  - `service-worker.ts`: Handled passkey credential creation, attached passkeys directly to existing login items in encrypted vault, and performed ECDSA assertions with sign counter updates.
  - `UnlockScreen.tsx`: Added instant `[ 👆 Unlock with Windows Hello / Touch ID ]` biometric authentication.
  - `SettingsScreen.tsx`: Added passkey provider configuration instructions, deep-link settings, and biometric unlock enrollment.
  - `VaultScreen.tsx` & `NewEntryForm.tsx`: Added passkey badges, enrolled credentials inspector, and passkey field preservation.
- **Sleek Session Enrollment Badges (Web & Mobile)**:
  - `src/app/settings/security/page.tsx`: Displaying sleek enrolled capability chips (`🛡️ Windows Hello / Touch ID`, `🔑 Passkey Provider`, `👆 Biometrics`, `🔢 Quick PIN`).
  - `mobile/src/screens/settings/SessionsScreen.tsx`: Added tactile chips for `👆 BIOMETRICS`, `🔢 QUICK PIN`, `WINDOWS HELLO / TOUCH ID`, and `PASSKEY READY`.

### ✅ What Was Done (Phase 4 & Phase 5: Android 14+ Credential Provider & Passkey Service)
- **Native Android Credential Provider Service (`mobile/android/`)**:
  - Added `androidx.credentials:credentials:1.3.0` and `credentials-play-services-auth:1.3.0` to `build.gradle`.
  - Created `credential_provider_config.xml` declaring `TYPE_PUBLIC_KEY_CREDENTIAL` and `TYPE_PASSWORD_CREDENTIAL`.
  - Declared `VaultrCredentialProviderService` in `AndroidManifest.xml` with `BIND_CREDENTIAL_PROVIDER_SERVICE`.
  - Built `VaultrCredentialProviderService.kt`: handles `onBeginGetCredential` for FIDO2 passkeys, generates standard ASN.1 DER ECDSA P-256 signatures (`SHA256withECDSA`), updates sign counters, and matches RPs.
- **Native Store & React Native Bridge Updates**:
  - `AutofillCredentialStore.kt`: Extended `AutofillItem` with passkey fields, parsed passkey data from sync payloads, added `findPasskeys(rpId)`, `findPasskeyByCredentialId()`, and `updatePasskeySignCount()`.
  - `VaultrAutofillModule.kt`: Added `openCredentialManagerSettings()` (`Settings.ACTION_CREDENTIAL_PROVIDER`) and reported passkey stats in `checkStatus()`.
  - `mobile/src/store/vaultStore.ts`: Updated `syncAutofillCredentials` preparation to decrypt and sync passkey credentials into Android native keystore.
  - `mobile/src/services/autofill.ts`: Extended `AutofillDataset` with passkey fields and added `openCredentialManagerSettings()`.
  - `mobile/src/screens/settings/AutofillSettingsScreen.tsx`: Made Passkeys row interactive with enrolled count badge and 1-tap navigation to Android Credential Provider settings.
- **Native Build & Physical Device Deployment (`0.2.10 (Build 10)`)**:
  - Resolved Android 14 API 34+ compilation error by migrating exception classes to `android.credentials.*` (`ClearCredentialStateException`, `GetCredentialException`, `CreateCredentialException`).
  - Compiled and installed debug APK targeting physical device 64-bit architecture (`arm64-v8a`) directly over wireless ADB (`192.168.1.42:34685`).
  - Verified package registration in Android OS: `VaultrCredentialProviderService` registered with `BIND_CREDENTIAL_PROVIDER_SERVICE`.
  - Re-bound Metro bundler on `0.0.0.0:8081` with live watch mode, established `adb reverse` tunnels (`tcp:8081`, `tcp:3000`), and verified live rendering of Vault home screen.
- **Passkey Display Redesign & Minimal Theming (Detail & Edit Views)**:
  - **Detail View Mode**: Concealed raw passkey credentials (no raw `passkeyCredentialId`, `passkeyUserHandle`, or `passkeyRpId` shown) in favor of a sleek, minimal status card.
  - Displays "Passkey Configured", configured date (or fallback "Configured for passwordless sign-in"), a larger standalone `KeyRound` logo (no enclosing div/box), and an emerald `ACTIVE` status pill.
  - **Edit Mode Theme**: Swapped out amber/yellow accents for sleek sky blue (`#38bdf8`, `rgba(56, 189, 248, 0.08)`) across the linked passkey card, title, and key icon.
  - **Badge Unification**: Updated all passkey badge chips in `ItemPreviewCard.tsx`, `VaultFilteredScreen.tsx`, and `SessionsScreen.tsx` to match the sky blue theme.
  - **Ecosystem Parity**: Mirrored the minimal Passkey Configured card and standalone key icon across Web (`src/app/vault/page.tsx`) and Browser Extension (`extension/src/popup/VaultScreen.tsx`).
- **6-Digit Quick PIN Support & Ultra-Snappy Keypad Overhaul (`mobile/`)**:
  - `mobile/src/services/pin.ts`: Updated `setupPin` validation to strictly allow both 4-digit and 6-digit PINs (`pin.length !== 4 && pin.length !== 6`); preserves existing `pinLength` persistence.
  - `mobile/src/components/PinPad.tsx`:
    - Created `AnimatedDot` component with dynamic Reanimated spring pop (`scale: 1.22 -> 1.0` with `stiffness: 360, damping: 14`) and quick opacity transition upon digit entry; crisp pop-out upon backspace.
    - Added adaptive dot sizing and spacing (`dotSize: 12.5, dotGap: 13` for 6 digits; `dotSize: 14, dotGap: 18` for 4 digits).
    - Created `KeypadDigitButton` and `KeypadActionButton`: instantaneous `onPressIn` scale compression (`0.92`), surface highlight (`rgba(255, 255, 255, 0.14)`), 10ms tactile touch-down vibration, and snappy spring release (`stiffness: 420, damping: 16`).
    - Tightened error shake animation sequence to 240ms.
  - `mobile/src/screens/settings/SecuritySettingsScreen.tsx`:
    - Added interactive `4 Digits` vs `6 Digits` segmented pill selector in Quick PIN setup modal.
    - Updated modal copy, card descriptions, and success notifications to dynamically reflect PIN length.
  - `mobile/src/screens/UnlockScreen.tsx`:
    - Added 80ms yield before triggering PBKDF2 decryption so the final dot fill and spring scale render completely with zero frame drop.
- **Icon Semantics & Color System Overhaul (`mobile/`)**:
  - **Key Style Separation**:
    - Passkeys: Standardized on `KeyRound` (circular head, modern digital WebAuthn standard) in Sky Blue (`#38bdf8`) across item cards, badges, forms, and settings.
    - 2FA / Authenticator: Standardized on `Key` (classic notched skeleton key) in Violet (`#c084fc` / `#a78bfa`) across bottom tab navigation, screen headers, TOTP entry labels, and item badges.
    - Quick PIN: Decoupled numeric PIN from key icons; using `Hash` (`#`) in Amber (`#f59e0b`).
  - **Autofill Settings (`AutofillSettingsScreen.tsx`)**:
    - Replaced irrelevant `Sparkles` magic icon in Passkeys row with `<KeyRound size={18} color="#38bdf8" />`.
    - Replaced `KeyRound` in Indexed Vault Items row with `<Database size={16} color="#818cf8" />`.
    - Updated Passkey enrolled mini-badge pill to sky blue.
  - **Security Settings (`SecuritySettingsScreen.tsx`)**:
    - Upgraded Biometric Unlock icon to Emerald (`#10b981`).
    - Upgraded Auto-Lock Timeout icon to Amber (`#fbbf24`).
    - Upgraded Auto-Clear Clipboard icon to Sky Blue (`#38bdf8`).
  - **Settings & Account Management**:
    - `SettingsScreen.tsx`: Updated Account Settings row `User` icon from plain white to violet (`#a78bfa`).
    - `AccountSettingsScreen.tsx`: Replaced `KeyRound` in Vault Master Password card with `<Lock size={18} color="#fbbf24" />`.
    - `FolderManagerScreen.tsx`: Updated folder row icons from `#fafafa` to warm amber (`#fbbf24`).
  - **Item Form & Details**:
    - `ItemDetailScreen.tsx`: Added violet `Key` icon beside `AUTHENTICATOR` section heading.
    - `ItemFormScreen.tsx`: Added violet `Key` icon beside `2FA TOTP Secret Key (Optional)` form label.
    - `ItemPreviewCard.tsx`: Passkey and 2FA badges render side-by-side with distinct key glyphs and contrasting colors (`#38bdf8` and `#a78bfa`).
- **Type Checking Gate**: All subprojects compile cleanly with zero errors.

### ✅ What Was Done (Phase 6: Web & Extension Icon Semantics & Color Overhaul)
- **Standardized Key Style Separation & Colors Across Entire Ecosystem**:
  - **Passkeys (FIDO2 / WebAuthn)**: Exclusively standardized on `KeyRound` in Sky Blue (`#38bdf8` / `text-sky-400`):
    - `extension/src/popup/VaultScreen.tsx`: Passkey badges, header section, and enrolled inspection cards styled in Sky Blue.
    - `extension/src/popup/SettingsScreen.tsx`: Default Passkey Provider card and active pill updated to Sky Blue (`#38bdf8`, `<KeyRound size={13} />`).
    - `extension/src/popup/NewEntryForm.tsx`: Passkey enrolled status card updated to Sky Blue.
    - `extension/src/content-script/autofill.ts`: Injected Shadow DOM passkey prompt badge upgraded with inline SVG of `KeyRound` in Sky Blue (`#38bdf8`).
    - `src/app/vault/page.tsx`: Passkey item badges, Passkey filter pill, and Passkey section headers updated to Sky Blue `KeyRound`.
    - `src/components/vault/NewEntryDialog.tsx`: Passkey credential cards updated to Sky Blue `KeyRound`.
    - `src/app/settings/security/page.tsx`: PASSKEY PROVIDER session capability badge updated from amber to Sky Blue (`text-sky-400`, `bg-sky-950/60`, `border-sky-800/50`).
  - **2FA / Authenticator (TOTP)**: Exclusively standardized on `Key` (classic skeleton key) in Violet / Purple (`#c084fc` / `text-purple-400` / `text-violet-400`):
    - `extension/src/popup/VaultScreen.tsx`: Added violet `<Key size={9} /> 2FA` badge chip and `<Key size={11} color="#c084fc" />` header.
    - `extension/src/popup/NewEntryForm.tsx`: Added violet `Key` to "Add 2FA Secret" and "2FA Key" labels.
    - `src/components/layout/Sidebar.tsx`: Replaced `Fingerprint` with `<Key className="w-4 h-4 shrink-0" />` for Authenticator link.
    - `src/app/vault/authenticator/page.tsx`: Header icon updated from sky blue `Fingerprint` to violet `<Key className="w-5 h-5 text-purple-400" />`.
    - `src/app/vault/page.tsx`: Authenticator detail header, 2FA grid/list badges, and 2FA filter pill updated to violet `Key`.
    - `src/components/vault/NewEntryDialog.tsx`: Added violet `Key` to 2FA / TOTP buttons and field labels.
    - `src/app/vault/health/page.tsx`: Missing 2FA metric card and audit list items updated from sky blue `Fingerprint` to violet `Key`.
  - **Quick PIN**:
    - `src/app/settings/security/page.tsx`: QUICK PIN session badge updated from sky blue to Amber (`text-amber-400`, `bg-amber-950/60`, `border-amber-800/50`).
  - **Passwords**:
    - `src/app/settings/account/page.tsx`: Replaced `KeySquare` with `<Lock className="w-4 h-4" /> Link Password`.
    - `src/app/vault/health/page.tsx`: Weak Passwords metric card and audit badge updated from `Key` to `<Lock className="w-4 h-4 text-amber-400" />`.
  - **Vault Navigation & Empty States**:
    - `extension/src/popup/App.tsx`: Replaced `KeyRound` with `<Shield size={16} />` for Vault bottom tab.
    - `extension/src/popup/VaultScreen.tsx`: Replaced empty state icon from `KeyRound` to `<Shield size={28} color="var(--neutral-600)" />`.
- **Pre-Commit Verification**:
  - Root type check (`npx tsc --noEmit`): 0 errors.
  - Extension Webpack production build: 0 errors.

### ✅ What Was Done (Phase 7: Mobile Password Generator Wrapping & Sleek Minimal History)
- **Multi-Line Wrapping for Long Passwords (`mobile/src/screens/GeneratorScreen.tsx`)**:
  - Replaced `<ScrollView horizontal showsHorizontalScrollIndicator={false}>` with `<View style={styles.outputDisplayWrapper}>`.
  - Added adaptive monospace font sizing (`16px`, `17.5px`, `19px`) and line-heights (`24px`, `25px`, `27px`) so long passwords (up to 64 characters) wrap cleanly across lines without horizontal scrolling or text clipping.
- **Sleek, Minimal History Design (No Div Clutter)**:
  - Eliminated boxed card containers around individual history items (`historyRow`).
  - Implemented clean borderless item rows separated by hair-thin horizontal dividers (`StyleSheet.hairlineWidth`).
  - Added visual `CURRENT` badge for the top active password in history.
  - Added inline copy confirmation pill (`✓ Copied`) per row with isolated `copiedId` state.
  - Added clean "Clear" button and empty state when history is cleared.
- **Auto-Record Bug Fix**:
  - Fixed bug where changing length, toggling character options, switching modes, or regenerating seeds failed to appear in history.
  - Implemented a 120ms debounced auto-record `useEffect` that listens to `currentPassword` changes and prepends newly generated credentials into `history`.
  - Added persistent storage using `AsyncStorage` (`@vaultr_generator_history_v1`) so recent history survives tab switching and app restarts.
- **Verification**:
  - Mobile TypeScript check (`npx tsc --noEmit`): 0 errors.
  - Root TypeScript check (`npx tsc --noEmit`): 0 errors.
  - Android Gradle build: `.\gradlew.bat assembleDebug` completed with code 0 (`BUILD SUCCESSFUL in 3m 15s`).

### ✅ What Was Done (Phase 8: Bitwarden-Level Browser Takeover, 2FA Autofill & Advanced Shortcuts)
- **Chromium Native Password Manager Override (`extension/`)**:
  - Added `"privacy"` and `"contextMenus"` permissions to `extension/manifest.json`.
  - Implemented `chrome.privacy.services.passwordSavingEnabled.set({ value: false })` and autofill suppression in `service-worker.ts`.
  - Chromium browsers (Edge/Chrome/Brave) now display the native managed banner: *"This setting is managed by the 'VaultR' extension"*.
  - Added boot restoration for `vaultr_default_manager` in service worker initialization.
  - Built dedicated "Make VaultR Default Password Manager" card in `SettingsScreen.tsx` with live status detection (`GET_BROWSER_OVERRIDE_STATUS`) and `✓ MANAGING BROWSER PASSWORD SETTING` indicator badge.
- **Autofill 2FA & Direct OTP Field Detection (`extension/`)**:
  - Added RFC 6238 TOTP computation (`generateTOTP`) directly in background service worker matching logins.
  - Implemented automatic TOTP clipboard copy upon autofilling login credentials with configurable toggle (`vaultr_autocopy_2fa`).
  - Created isolated Shadow DOM floating toast pill (`showInPageToast`) with emerald check badge and monospace code display.
  - Built direct OTP / 2FA field detection (`autocomplete="one-time-code"`, `otp/totp/2fa` names/IDs, and split 6-box cell inputs).
  - Built 1-tap OTP dropdown pill anchored to OTP fields (`showOtpDropdown`), supporting single inputs and distributing digits across split 6-cell boxes.
- **Advanced Autofill Extensions & Shortcuts**:
  - Registered keyboard shortcuts in manifest: `Ctrl+Shift+L` / `Command+Shift+L` to autofill matching credentials, `Ctrl+Shift+T` / `Command+Shift+T` to copy 2FA code.
  - Registered context menus: `VaultR` -> `Autofill Credentials`, `Copy 2FA Code`, `Generate Secure Password`.
  - Implemented form submission detection and non-intrusive top-right prompt: *"Save password to VaultR?"* / *"Update password in VaultR?"*.
- **Verification**:
  - Root TypeScript check (`npx tsc --noEmit`): 0 errors.
  - Extension TypeScript check (`npx tsc --noEmit`): 0 errors.
  - Webpack production bundle build: compiled successfully with code 0.



#### 1. Core Alert Dialog Button Redesign (`mobile/src/components/CustomAlertOverlay.tsx`)
- **Action Hierarchy Prioritization**:
  - Automatically partitioned buttons into `actionButtons` (`b.style !== "cancel"`) and `cancelButtons` (`b.style === "cancel"`).
  - Ordered actions so the primary/destructive action is positioned on **TOP**, and the secondary/cancel action is positioned at the **BOTTOM**.
- **Tactile Button Containers ("Divs") & Visual Styling**:
  - **Destructive Button** (`style === "destructive"`): Solid red button container (`#dc2626`, 14px border radius, 48px min-height, border `rgba(239, 68, 68, 0.4)`, red elevation/shadow, bold white text `#ffffff`, activeOpacity 0.8).
  - **Primary Button** (`style === "default"` or standard): Solid high-contrast light button (`#f4f4f5`, 14px radius, 48px min-height, dark text `#09090b`, activeOpacity 0.8).
  - **Cancel Button** (`style === "cancel"`): Sleek dark surface container (`#18181b`, border `rgba(255, 255, 255, 0.08)`, 14px radius, 48px min-height, text `#d4d4d8`, activeOpacity 0.7) for clear tactile geometry while subordinating to the top action.

#### 2. Screen-Level Button Audit & Explicit Ordering
- **`mobile/src/screens/settings/SessionsScreen.tsx`**:
  - Updated `handleRevokeSession` to explicitly order `[Revoke (destructive), Cancel (cancel)]`.
  - Updated `handleRevokeAllOther` to explicitly order `[Sign Out All (destructive), Cancel (cancel)]`.
- **`mobile/src/screens/TrashScreen.tsx`**:
  - Updated `handleRestoreItem` to explicitly order `[Restore (default), Cancel (cancel)]`.
  - Updated `handleRestoreAll` to explicitly order `[Restore All (default), Cancel (cancel)]`.
- **`mobile/src/screens/settings/DataScreen.tsx`**:
  - Updated `handleExportCsv` to explicitly order `[Export Plain Text CSV (destructive), Cancel (cancel)]`.
  - Updated `handleRevertImport` to explicitly order `[Revert Import (destructive), Cancel (cancel)]`.
- **`mobile/src/screens/ItemDetailScreen.tsx`**:
  - **Added confirmation guard** to header trash button (`Move to Trash?` confirmation dialog before moving items to trash).
  - Updated unsaved edits back alerts (hardware back, predictive back, nav back) to order `[Discard (destructive), Keep Editing (cancel)]`.
- **`mobile/src/screens/SettingsScreen.tsx`**:
  - **Added confirmation guard** to `Sign Out Account` button to prevent accidental logouts.
- **`mobile/src/screens/ItemFormScreen.tsx`**:
  - **Added unsaved changes confirmation** (`isFormDirty` check) on close button (`X`), predictive back swipe, and Android hardware back button.
- **`mobile/src/components/PurgeConfirmModal.tsx`**:
  - Aligned button heights (48px), radius (14px), and color tokens with `CustomAlertOverlay`.

#### 3. Buttery-Smooth Premium Modal Transitions (`CustomAlertOverlay`, `PurgeConfirmModal`, `FolderManagerScreen`, `FolderSelectModal`)
- **Eliminated Spring Wobble & Disjointed Timings**:
  - Replaced abrupt 140ms/200ms springs and mismatched opacity timers with Apple/Linear-grade cubic bezier curves.
  - **Open**: `Easing.bezier(0.16, 1, 0.3, 1)` over 240ms with synchronized `opacity` (0 -> 1), tight `scale` (0.96 -> 1.0), and micro-float `translateY` (10 -> 0) for an elegant glide onto glass with zero bounce.
  - **Close**: `Easing.bezier(0.2, 0, 0, 1)` over 160ms with smooth fade (`opacity` 1 -> 0), subtle scale down (0.96), and descent (6px) with zero jank or lag.

#### 4. Centered Mobile Unlock Screen & Launcher App Icon (`scripts/generate-app-icons.js`, `mobile/assets/`)
- **Visual Center Recalibration on V-Tip**:
  - Fixed SVG translation matrix across icon generation scripts from old asymmetric bounding box center (`-420.4, -498.8`) to the true visual center on the shield V-tip, keyhole, and shackle (`-500.5, -498.8`).
  - Regenerated `mobile/assets/vaultr-lock-dark-transparent.png` and `public/brand/vaultr-lock-dark-transparent.png`, eliminating the ~72px horizontal right-drift and centering the lock body dead-center inside the Unlock screen's `lockBox`.
- **Launcher App Icon Safe-Zone Calibration**:
  - Calibrated adaptive icon foreground scale to `0.55` (and solid icon to `0.52`, round to `0.48`), providing an even ~72px vertical breathing margin that prevents the shackle and V-tip from clipping against squircle and circular launcher cutouts while maintaining horizontal visual centering.
  - Re-generated `adaptive-icon.png`, `splash.png`, `vaultr-lock-dark-solid.png`, and Android mipmap icon drawables (`ic_launcher.webp`, `ic_launcher_round.webp`, `ic_launcher_foreground.webp`).
- **Compiled Android Production Release APK**:
  - Executed `.\gradlew.bat assembleRelease` in `mobile/android` (Build completed successfully in 4m 43s).
  - Output binary: `mobile/android/app/build/outputs/apk/release/vaultr-v0.2.10-release.apk` (139.5 MB).

#### 5. Universal Version Bump to v0.2.10 & Synchronized Release Manifests
- **Synchronized Package Manifests**:
  - `package.json`: Bumped to `0.2.10`.
  - `packages/core/package.json`: Bumped to `0.2.10`.
  - `packages/core/src/version.ts`: Updated `VAULTR_VERSION = "0.2.10"`, `VAULTR_MOBILE_VERSION = "0.2.10"`, `VAULTR_BUILD_NUMBER = "2026.09.12"`.
  - `extension/package.json`: Bumped to `0.2.10`.
  - `extension/manifest.json`: Bumped to `0.2.10`.
  - `mobile/package.json`: Bumped to `0.2.10`.
  - `mobile/app.json`: Bumped to `0.2.10`, incremented `versionCode` to `10`.
  - `mobile/android/app/build.gradle`: Incremented `versionCode` to `10`, updated `versionName` to `"0.2.10"`.
- **Interactive Changelog**:
  - Added `v0.2.10` release entry (*"Card Back Realism, Tactile Dialogs & Brand Geometry"*) with categorized tags to `src/app/changelog/page.tsx`.

#### 6. GitHub Pull Requests & Release v0.2.10 Deployment
- **Pull Request #15 (Pre-Bump Refinements)**:
  - Title: `🎨 Polish Mobile Dialog Actions, Fluid Transitions & App Icon Geometry`
  - URL: `https://github.com/Yashraj-Jangra/vaultr/pull/15`
  - Merged cleanly into `main` via merge commit `a1a4f9b`.
- **Pull Request #16 (Version Bump to 0.2.10)**:
  - Title: `📌 bump version to 0.2.10`
  - URL: `https://github.com/Yashraj-Jangra/vaultr/pull/16`
  - Merged cleanly into `main` via merge commit `557cd0a`.
- **GitHub Release v0.2.10**:
  - Tag: `v0.2.10` (pushed to `origin`).
  - Title: `VaultR v0.2.10 — Card Back Realism, Smooth Dialogs & Icon Alignment`.
  - Attached Asset: `vaultr-v0.2.10-release.apk` (139.5 MB standalone release APK).
  - Release Notes: Written in clean, non-technical, human-understandable language for end users.
- **Docker Deployment Fix (`docker-compose.yml`)**:
  - Switched MinIO container image to official mirror `quay.io/minio/minio:latest` across `dev` and `main` to eliminate Docker Hub anonymous pull rate-limiting and auth errors in Portainer.

### 📋 What's Planned Next & Feature Roadmap Backlog

#### 1. Passkey & Passwordless Hardware Authentication
- **Android 14+ Credential Manager (`androidx.credentials`)**:
  - Implement native `CredentialProviderService` so VaultR acts as a first-class Passkey provider across Android apps and Chrome alongside Google Password Manager.
- **Browser Extension WebAuthn Interceptor**:
  - Intercept `navigator.credentials.create()` and `navigator.credentials.get()` to register and authenticate FIDO2 passkeys directly in Chrome/Edge/Brave.
- **WebAuthn PRF (`hmac-secret`) Vault Unlock**:
  - Unlock VaultR via YubiKey NFC, Windows Hello, or Mac Touch ID without entering a master password, deriving the AES-256-GCM vault key directly from the hardware passkey.
- **Better-Auth Passkey Plugin for Account Login**:
  - Enable passkey-based account sign-in on `src/lib/auth/auth.ts` for frictionless authentication.

#### 2. Zero-Knowledge Sharing & Security Architecture
- **VaultR Send (Ephemeral Encrypted Sharing)**:
  - Create single-use or timed self-destructing links for sharing secrets, credentials, or encrypted files with non-VaultR users (client-side encrypted with decryption key in URL hash fragment `#key`).
- **Emergency Access (Digital Will / Trusted Contacts)**:
  - Allow designated trusted emergency contacts to request vault access with a configurable approval waiting period (7–30 days) and automated check-ins.
- **Duress PIN & Decoy Vault (Mobile)**:
  - Secondary PIN on mobile unlock screen that silently loads a decoy/empty vault for personal security during coercive scenarios.
- **Travel Mode / Geo-Fenced Vaults**:
  - Flag sensitive items as "Do Not Travel", temporarily wiping them from mobile storage during border crossings and restoring them via web toggle.

#### 3. Creative & Delightful User Experiences
- **Disposable Privacy Email Alias Generator**:
  - Integrated 1-click disposable alias generation (via Cloudflare Email Routing, SimpleLogin, or self-hosted mail domains) directly from password generation views and the browser extension.
- **Audio-Haptic Rotary Safe Tumbler (Mobile)**:
  - Interactive mechanical safe dial with tactile micro-clicks for quick PIN unlock, master key visual verification, or easter egg security achievements.
- **Camera OCR Card & Document Scanner**:
  - On-device Google ML Kit scanner on Android to instantly scan physical credit card numbers, expiry dates, and ID cards into new vault items without manual typing.
- **Passphrase Poetry & Themed Diceware Generator**:
  - Cryptographic passphrase generator featuring curated dictionaries (Cyberpunk, Sci-Fi, Nature, Astronomy) accompanied by visual mnemonic icon glyphs.
- **Live Security Breach Radar**:
  - Dynamic radar animation in the Security Hub visualizing compromised credentials (via k-anonymity HaveIBeenPwned lookups), password age decay, and 1-click change recommendations.
- **Browser Extension Floating Inline Pill**:
  - Sleek floating suggestion badge directly inside webpage login fields for one-tap autofill.
- **Offline Encrypted Local Cache**:
  - Client-side SQLite/WatermelonDB encrypted cache on mobile for full offline vault availability during airplane mode or outages.

#### 4. Self-Hosting & DevOps Operations
- **Automated S3 & Local Encrypted Backup Snapshots**:
  - Scheduled automated backups of PostgreSQL database and MinIO storage into an encrypted `.vaultr.backup` archive exported to offsite S3 or local disk.
- **Custom Item Templates & Schema Builder**:
  - Allow users to build custom category schemas (SSH Keys, Wi-Fi Networks, Crypto Seeds, Software Licenses, API Tokens).

#### 5. Plausible Deniability, Anti-Forensics & Stealth Security
- **Ghost Vault (Plausible Deniability Partition)**:
  - Secondary master password that decrypts a completely separate, plausible dummy vault populated with benign everyday logins (Netflix, Reddit, Spotify) and realistic history, leaving zero cryptographic evidence of the true vault partition.
- **Image Steganography ("Hidden in Plain Sight")**:
  - Client-side WebCrypto steganography that embeds an encrypted recovery seed phrase or emergency backup bundle inside any standard JPEG/PNG photo in your gallery.
- **NFC Hardware Tap-to-Unlock**:
  - Require tapping a physical NFC ring, card, or YubiKey NFC to phone to supply a hardware entropy shard required to decrypt the vault on mobile.
- **Honeytoken Credentials (Intrusion Tripwires)**:
  - Generate fake canary credentials (e.g. dummy AWS keys or decoy login accounts). If touched or queried anywhere on the web, trigger an immediate emergency alert push notification to your phone.
- **Auto-Wipe & Tamper Resistance**:
  - Configurable hardware wipe policy (e.g. 5 consecutive failed biometric/master password attempts permanently wipes all local cached vaults and decryption keys from the device).

#### 6. Sensory Haptics, Audio Soundscapes & Gyroscopic Physics
- **Mechanical Safe Audio-Haptic Soundscape**:
  - Satisfying sound design on mobile: authentic mechanical tumbler clicks on dial rotation, heavy steel bolt slide on vault unlock, and crisp micro-relay shutter on item lock (with master volume toggle).
- **Gyroscope-Driven Rainbow Foil & Parallax (Mobile)**:
  - Real-time device gyroscope parallax on payment cards and preview badges, simulating holographic rainbow foil, brushed metallic highlights, and gold leaf reflection as the phone is tilted.
- **Dynamic Vault Aura**:
  - Ambient glowing backdrop on unlock and dashboard subtly shifts colors based on live security health (Emerald = All Healthy, Amber = Expired/Old Passwords, Crimson Pulse = Active Breach Detected).

#### 7. Developer Ecosystem & Terminal Superpowers
- **VaultR CLI & Secret Injection (`vaultr run -- <cmd>`)**:
  - Command-line tool that injects encrypted credentials and API keys directly into child process environment variables without creating insecure plain text `.env` files on disk.
- **Native SSH Agent & Biometric Signing**:
  - Allow VaultR to act as an `ssh-agent` provider: store encrypted Ed25519/RSA SSH private keys in the vault, prompting your mobile app or fingerprint sensor for authorization every time a terminal runs `ssh` or `git push`.
- **Webhook Expiry & Security Alerts**:
  - Outbound webhooks to Discord, Telegram, or Slack for expiring API keys, TLS certificates, or domain renewal alerts stored in vault items.

#### 8. Collaborative Zero-Knowledge & Split-Key Inheritance
- **Shamir's Secret Sharing (Cryptographic Multi-Key Quorum)**:
  - Mathematically divide the emergency master recovery key into $k$-of-$n$ shares (e.g., 3 of 5). Distribute shares among trusted family members or locations; no individual can compromise the vault without the threshold quorum.
- **Zero-Knowledge Shared Family/Team Folders**:
  - Asymmetric ECDH / RSA-4096 envelope encryption allowing multiple VaultR users to collaborate on shared folders with fine-grained read/write permissions without ever exposing individual master passwords.

---

## Previous Session: Credit Card Back Face Redesign, Microtext & Logo Alignment (2026-09-12) · Branch: `dev`

### ✅ What Was Done

#### 1. Web Credit Card Back Face Redesign & Full Logo Layout (`src/components/vault/DialogPreviews.tsx`, `src/app/vault/page.tsx`)
- **Aesthetic Back Face Redesign (Real Card Feel)**:
  - Removed glowing green `256-BIT AES-GCM` badge and glowing amber `SECURITY SEAL` div.
  - Added top header with uppercase item name (`name || cardName || "VAULT CARD"`) on left and `"REFERENCE CARD"` on right.
  - Added realistic signature panel with `"Authorized Signature"` and white CVV box.
  - Enriched card back with authentic banking micro-text and security features:
    - Easter egg header: `NOT ISSUED BY US · WE DON'T EVEN HAVE YOUR KEYS`.
    - Easter egg disclaimer: `"Digital reference card encrypted on-device with AES-256-GCM. Not valid for actual payments, cash advances, or bribing cashiers."` (omits domains/URLs).
    - Redesigned 4-arc EMVCo Contactless wave SVG and replaced `CID 8492` with `CONTACTLESS`, aligned to the right side below the disclaimer text.
  - Reorganized bottom brand row with border divider:
    - **Left**: Enlarged full VaultR logo with text (`/brand/vaultr-full-dark-transparent.png`, `h-[4.4cqw]`) at 70% opacity.
    - **Right**: `VAULTR ZERO-KNOWLEDGE` text watermark.
  - Replaced "Other" network brand background with neutral dark charcoal (`#18181b` / `#131316` / `#0a0a0c`).
- **Per-Field Silent Click-to-Copy**:
  - Implemented direct clipboard copy on individual front card fields: card number (digits only), cardholder name, and expiry date.
  - Implemented direct clipboard copy on CVV value box on back face.
  - Wrapped each field in `e.stopPropagation()` with `cursor-default` so clicking a field never triggers the card flip gesture or creates visual disruption.
- **Card Number Alignment & Smooth Show/Hide Animation**:
  - Replaced `mt-auto mb-[5cqw]` with `my-auto pt-[2cqw]` to position the card number slightly below center.
  - Eliminated show/hide vertical layout jump by standardizing invariant character slots (`w-[3.8cqw] h-[6cqw]`).
  - Added smooth sequential cascade cross-fade animation with subtle scale and fade transitions between masked circular dots and unmasked digits.

#### 2. Mobile Credit Card Back Face Redesign & Full Logo Layout (`mobile/src/components/ItemPreviewCard.tsx`)
- **Aesthetic Back Face Redesign (Real Card Parity)**:
  - Removed neon green `sealBadge` and amber `hologramMini` containers.
  - Added `topHeader` with `itemLabel` on left and `referenceLabel` (`"REFERENCE CARD"`) on right in clean uppercase monospace.
  - Upgraded `signaturePanel` with `"AUTHORIZED SIGNATURE"` micro-label alongside cardholder signature text.
  - Enriched back face with security microtext and contactless symbol:
    - Easter egg header: `NOT ISSUED BY US · WE DON'T EVEN HAVE YOUR KEYS`.
    - Easter egg disclaimer: `"Digital reference card encrypted on-device with AES-256-GCM. Not valid for actual payments, cash advances, or bribing cashiers."`
    - Redesigned 4-arc EMVCo Contactless wave SVG and replaced `CID 8492` with `CONTACTLESS`, aligned to the right side below the legal disclaimer.
  - Upgraded `bottomRow`:
    - **Left**: Enlarged full VaultR logo with text (`mobile/assets/vaultr-full-dark-transparent.png`, 15x78) at 72% opacity.
    - **Right**: `VAULTR ZERO-KNOWLEDGE` text watermark.
  - Replaced "Other" theme with neutral dark charcoal (`bg: "#131316", border: "#222228"`) and neutral fallback brand text (`#a1a1aa`).
- **Per-Field Silent Tap-to-Copy**:
  - Wrapped number, cardholder name, and expiry date in `<TouchableOpacity activeOpacity={1}>` calling `copyToClipboardWithAutoClear`.
  - Wrapped CVV box on back face in `<TouchableOpacity activeOpacity={1}>` calling `copyToClipboardWithAutoClear`.
  - Zero opacity flash, preserving user's auto-clear clipboard timeout settings.
  - **1:1 Web Background Gradient & Vector Overlay Replication**:
    - Replaced flat solid hex colors on mobile cards with multi-stop SVG LinearGradients matching Web 1:1:
      - **Visa**: `from-[#0A0D1A] via-[#151233] to-[#2B1B54]` + dual sine waves + ambient purple glow orb.
      - **Mastercard**: `from-[#1a1a1c] via-[#141415] to-[#0a0a0b]` + red/amber glow orbs.
      - **AMEX**: `from-[#141414] via-[#090909] to-[#000000]` + concentric amber borders + diagonal sheen.
      - **Discover**: `from-[#1F0F07] via-[#0C0603] to-[#020101]` + 3 orange concentric rings (r=96, 80, 64) + bottom-left glow.
      - **RuPay**: Deep tilted Indian flag tricolor gradient with obsidian black/grey in between (`#2e1406` dark saffron -> `#0b0b0e` dark charcoal black/grey -> `#021a12` dark emerald) + dual flowing saffron top waves + dual flowing emerald bottom waves + 30° tilted guilloche micro-lines (center circle completely removed).
      - **Other / Default / Custom**: exact multi-stop charcoal and dark slate gradients.
    - Removed fingerprint watermark SVG completely from both Web and Mobile card preview.
    - Applied identical gradient background to both Front and Back card faces.
    - Upgraded LoginKeycard (`#1a1a20` to `#0d0d10`), ProfileBadge (vertical `#111115` to `#070709` + accent gradient bar), and NotePaper (golden multi-stop top bar).

#### 3. Edit & Preview Mode Visibility & Synchronization
- **Edit / Create Mode Always Visible**:
  - Web (`src/components/vault/NewEntryDialog.tsx`): Passed `isNumberVisible={true}` to both single-column and multi-column `DynamicPreviewCanvas` instances so the card preview always displays full unmasked digits in edit/create mode.
  - Mobile (`mobile/src/screens/ItemFormScreen.tsx`): Passed `isNumberVisible={true}` to `ItemPreviewCard` so the card preview always displays full unmasked digits in edit/create mode.
  - Input fields in both Web and Mobile already display unmasked editable characters.
- **Preview Mode Show/Hide Synchronization**:
  - Web (`src/app/vault/page.tsx`):
    - Added controlled `visible?: boolean` prop support to `MaskedValue` and forwarded it from `DetailRow`.
    - Bound both `Number` and `CVV` rows in `ExpandedDetails` to `showCard` state with `visible={showCard} onToggle={setShowCard}`.
    - Synchronized `CreditCardGraphic` with `showCard`, ensuring toggling either field row or clicking the eye toggles both detail fields and the preview card simultaneously.
    - Added `useEffect` on `itemId` change to reset `showCard` to `false` when switching items in the vault list.
  - Mobile (`mobile/src/screens/ItemDetailScreen.tsx`):
    - Verified that `showPassword` state controls both `cardNumber` and `cvv` in `FieldRow`, as well as `ItemPreviewCard` (`isNumberVisible={showPassword}`), maintaining 100% synchronized reveal and masking.

#### 4. Card Vibration Isolation & Copy Toast Synchronization (`mobile/src/components/Interactive3DCard.tsx`, `mobile/src/components/ItemPreviewCard.tsx`, `mobile/src/screens/ItemDetailScreen.tsx`)
- **Card Vibration Isolation**:
  - Removed `wasTap` auto-flip logic from `panGesture.onEnd` in `Interactive3DCard.tsx` so a simple tap or click never flips the card or vibrates.
  - Removed haptic vibration from `onFinalize` when `!success` (e.g. touch down and release without dragging), eliminating the vibration on every tap/click.
  - Card rotation vibration (`Vibration.vibrate(12)`) now strictly fires only when the card is actually rotated (either through a completed horizontal swipe flip exceeding threshold/velocity or via the dedicated "Flip Card" button).
- **Preview Card Copy Haptics & "Copied to clipboard" Popup**:
  - Added `onCopy?: (label: string, value: string) => void` to `ItemPreviewCardProps` and forwarded it to `CreditCardVisual`, `CreditCardBackVisual`, and `LoginKeycardVisual`.
  - Linked `onCopy={copyToClipboard}` in `ItemDetailScreen.tsx`, displaying the floating `"Copied to clipboard"` pill with green checkmark when tapping Card Number, Cardholder Name, Expiry Date, CVV, or Username on the preview card.
  - Added local fallback animated pill inside `ItemPreviewCard` when rendered outside `ItemDetailScreen`.
  - Added `Vibration.vibrate(12)` to `copyToClipboard` in `ItemDetailScreen.tsx` so all regular copy button fields also trigger tactile haptics.

#### 5. Discover & AMEX Brand Logo Adjustments (`mobile/src/components/ItemPreviewCard.tsx`)
- **Discover Logo Clipping Fix & Subtle Size Increase**:
  - Replaced the unclipped bottom-truncated crescent path with the full official sunset gradient `<Ellipse cx={258.75} cy={250} rx={37.52} ry={37.65} fill="url(#discOrangeGrad)" />`.
  - Expanded `viewBox` from `25 213 450 73` to `20 206 458 86`, providing comfortable margin around all letter strokes and the 'O' ellipse.
  - Increased rendered dimensions on mobile from `78x16` to `88x18` (+13% size increase).
- **AMEX Logo Size Increase & Border Padding**:
  - Increased rendered dimensions on mobile from `50x32` to `58x34` (+16% size increase).
  - Adjusted `viewBox` from `51 182 424 160` to `48 180 430 164` to provide full clearance for the 3px white stroke outline.
  - Web preview canvas (`src/components/vault/DialogPreviews.tsx`) remains completely untouched.

#### 6. Verification & Zero-Error Compilation
- `npx tsc --noEmit` on root / web: 0 errors.
- `npx tsc --noEmit` on mobile: 0 errors.

#### 7. Release Sync, Pull Request & Main Merge
- Synchronized local `dev` commits to `origin/dev`.
- Opened GitHub Pull Request **#14**: *"✨ Credit Card Visual Parity, Microtext Security Overlays & Mobile Interaction Polish"*.
- Included clean, human-readable changelogs categorized by type with emojis (Feature, Brand Themes, Mobile Parity, Brand Logo Polish).
- Successfully merged PR #14 into `main` and returned to working branch `dev`.

### 📋 What's Planned Next
- Proactively suggest version bump for next milestone.
- Verify continuous swipe gesture, flip button state, and card copying on real devices.

---

## Previous Session: Swipe Gesture to Flip Credit Cards (Issue #5) (2026-09-11) · Branch: `dev`

### ✅ What Was Done

#### 1. Mobile 3D Swipe to Flip Gesture (`mobile/src/components/Interactive3DCard.tsx`, `mobile/src/App.tsx`)
- Wrapped root in `<GestureHandlerRootView>` in `mobile/src/App.tsx` for gesture lifecycle support.
- Implemented `Gesture.Pan()` in `Interactive3DCard` with continuous horizontal translation-to-degree mapping:
  - Configured `activeOffsetX([-10, 10])` and `failOffsetY([-16, 16])` so vertical scroll in `ItemDetailScreen` is completely unimpeded.
  - Added real-time 3D perspective tilt (`rotateX`, `rotateY`), dynamic elevation (`scale: 1.03`), dynamic shadow casting, and dynamic rim highlights.
  - Bidirectional flip mechanics: flick velocity (`|vx| > 350`) or midpoint angle (`|delta| > 35°`) triggers physics spring settling (`withSpring`).
  - Added native haptic feedback (`Vibration.vibrate(12)`) on snap.
  - Maintained accessible tap-to-flip fallback (<8px movement) and flip button pill below card.
  - Normalized backface visibility and z-index switching to eliminate mirror rendering flicker.

#### 2. Web 3D Swipe & Drag to Flip Gesture (`src/components/vault/DialogPreviews.tsx`, `src/app/vault/page.tsx`, `src/components/vault/NewEntryDialog.tsx`)
- Extracted `DetailedCardFrontFace` and built `DetailedCardBackVisual` for Web with 100% design parity:
  - Realistic magnetic stripe across top with gloss reflection bar.
  - Signature strip with cardholder name and signature label.
  - CVV box showing real CVV when revealed (`isNumberVisible ? cvv : "•••"`).
  - 256-Bit AES-GCM security badge and zero-knowledge legal disclaimer.
  - Bottom row with "VAULTR ZERO-KNOWLEDGE" watermark and "SECURITY SEAL" hologram.
- Implemented Pointer Events gesture tracker in `DetailedCardVisual`:
  - 1:1 real-time drag tracking with `touch-pan-y` allowing smooth modal scrolling while capturing horizontal swipes.
  - Directional continuous rotation with Apple-like spring cubic-bezier transition (`cubic-bezier(0.16, 1, 0.3, 1)`).
  - Aligned animation directions so swiping left flips left and swiping right flips right across both Mobile and Web.
  - Tap-to-flip and flip button pill below card.
- Wired `cvv` and `isNumberVisible` props through `CreditCardGraphic` in `src/app/vault/page.tsx` and `DynamicPreviewCanvas` in `src/components/vault/NewEntryDialog.tsx`.

#### 3. Native Android Release Build (`vaultr-v0.2.9-release.apk`)
- **Compilation & Packaging**:
  - Ran `npx tsc --noEmit` on both root and mobile workspaces (0 TypeScript errors).
  - Executed `./gradlew.bat assembleRelease` in `mobile/android` (Build completed successfully in 5m 49s).
  - Bundled 3,220 modules into offline Hermes JavaScript bundle (`index.android.bundle`).
  - Successfully produced standalone signed release APK: `mobile/android/app/build/outputs/apk/release/vaultr-v0.2.9-release.apk` (146,274,268 bytes).
  - Packed latest interactive 3D swipe-to-flip credit card physics, gesture handlers, and predictive back navigation.

#### 4. Continuous Unlimited Directional Flip & State Synchronization (`Interactive3DCard.tsx`, `DialogPreviews.tsx`)
- **Unlimited Directional Rotation**:
  - Eliminated hardcoded angle clamping and resetting to 0°/180° upon spring completion, resolving the oscillation where repeated right swipes reversed to the left.
  - Formulated continuous modular rotation: swiping right advances `+180°` unlimited times (0° → 180° → 360° → 540° → 720°...), and swiping left advances `-180°` unlimited times.
  - Implemented `isBackAngle` helper worklet calculating face visibility from normalized angle `((rot % 360) + 360) % 360 in (90, 270)`.
- **Flip Button & Gesture State Synchronization**:
  - Integrated `useAnimatedReaction` observing `flipRotation.value` directly on the UI thread to keep React's `flipped` state 100% synchronized with the visible face across all gestures, flicks, and interruptions.
  - Upgraded `toggleFlip()` to compute orientation from current rotation angle, advance `+180°` forward, and update button label immediately without desync.
  - Added cancellation recovery in `onFinalize` to snap half-turned cards cleanly to the nearest 180° face if a gesture fails or is cancelled by parent scrolling.
  - Aligned Web's `DetailedCardVisual` (`DialogPreviews.tsx`) tap and button handler to advance forward `prev + 180` for 100% cross-platform parity.

### 📋 What's Planned Next
- Connect physical Android device or start emulator to test/stream APK install (`adb install -r`).
- Verify continuous swipe gesture and flip button state synchronization directly on device.
- Prepare version bump if ready.

---

## Previous Session: Custom Field Type Toggle for All Templates (2026-09-11) · Branch: `dev`

### ✅ What Was Done

#### 1. Added Custom Field Type Toggle (Text or Secret) to All Templates on Web App
- **Scope**: Site only (`src/components/vault/NewEntryDialog.tsx`), with no modifications to mobile app.
- **Implementation**:
  - Extracted a reusable, accessible `CustomFieldsSection` component supporting dynamic type switching between `"text"` and `"hidden"`.
  - Added the toggle button (`Lock` / `Secret` vs `FileText` / `Text`) with interactive active/surface styling.
  - Automatically rendered `SecretInput` (with eye show/hide mask toggle) when field type is `"hidden"`, and standard `Input` when `"text"`.
  - Replaced hardcoded password inputs and missing toggle controls across all templates:
    - `template === "login"`: Refactored to use `CustomFieldsSection`.
    - `template === "card"`: Replaced hardcoded password input with `CustomFieldsSection`.
    - `template === "address"`: Replaced hardcoded password input with `CustomFieldsSection`.
    - `template === "profile"`: Replaced hardcoded password input with `CustomFieldsSection`.
    - `template === "note"`: Added `CustomFieldsSection` below Secure Note textarea.
    - Bento layout (`renderBentoFields`): Replaced hardcoded password input with `CustomFieldsSection` (with `scrollable` and `showEmptyState` options).
  - Verified `handleSave` correctly persists `type: f.type || "text"` across all templates and `DetailRow` masks hidden custom fields in the vault view.

### 📋 What's Planned Next
- Work on Issue #5: Swipe gesture to flip credit cards.
- Test and verify across platforms.

---

## Previous Session: Unify Card Fields Into Single Division (2026-09-11) · Branch: `dev`

### ✅ What Was Done

#### 1. Unified All Card Information Fields into Single Division
- **Rationale**: Previously, card fields were split across two separate divisions: `CARD DETAILS` (Name, Number) and `SECURITY & VALIDITY` (Expiry, CVV, PIN). All card info fields are now unified into a single clean `CARD DETAILS` group, keeping `PRIVATE NOTES` and `CUSTOM FIELDS` in their own separate sections.
- **Mobile (`mobile/src/screens/ItemDetailScreen.tsx`)**:
  - Unified Cardholder Name, Card Number, Expiry Date, CVV, and PIN into a single `CARD DETAILS` section group.
  - Dynamically adjusted divider flags across all card rows.
- **Website (`src/app/vault/page.tsx`)**:
  - Unified Name, Number, Expiry, CVV, and PIN under a single `<SectionGroup title="CARD DETAILS">`.
  - Maintained `CUSTOM FIELDS` and `PRIVATE NOTES` as separate sections below.
- **Extension (`extension/src/popup/VaultScreen.tsx`)**:
  - Combined Cardholder, Number, Expires, CVV, and PIN into a single `<div className="detail-section-group">` with `CARD DETAILS`.
  - Retained separate custom fields and notes divisions.

### 📋 What's Planned Next
- Work on Issue #5: Swipe gesture to flip credit cards.
- Test and verify across platforms.

---

## Previous Session: Dynamic Rotating "Other" Card Network Names (Issue #7) (2026-09-11) · Branch: `dev`

### ✅ What Was Done

#### 1. Dynamic Rotating Random Names for "Other" Card Network (Web & Mobile)
- **Core Package (`packages/core/src/types.ts`)**:
  - Exported canonical `DEFAULT_CARD_EASTER_EGGS` matching the site's default list:
    `["NOPE", "BRUH", "OOPS", "VOID", "LMAO", "FAKECARD", "UH-OH", "MYSTERYCARD", "GUESSWORK", "WHATEVERCARD", "ANXIETY EXPRESS", "ALIEN EXPRESS"]`.
  - Added `fallbackBrand?: string;` to `DecryptedCardPayload`.
  - Implemented `getRandomEggIndex(currentIndex: number | null, count: number): number` helper guaranteeing that whenever "Other" is re-selected from the dropdown, it selects a different random egg without colliding with the current egg name.
- **Site Configuration (`src/lib/site-config.ts`)**:
  - Replaced hardcoded array with `DEFAULT_CARD_EASTER_EGGS` from `@vaultr/core`.
- **Web App (`src/components/vault/NewEntryDialog.tsx`, `src/app/vault/page.tsx`)**:
  - Updated both Split and Bento layout `Select` network controls to call `getRandomEggIndex(prev, eggs.length)` on "Other" selection.
  - Initialized `fallbackIndex` from `initialData?.payload?.fallbackBrand` on edit load.
  - Persisted `fallbackBrand` in decrypted payload on save when `effectiveBrand === "Other"`.
  - Passed `fallbackBrand` to `DetailedCardVisual` in `src/app/vault/page.tsx` for saved cards in vault view.
- **Mobile App (`mobile/src/store/vaultStore.ts`, `mobile/src/screens/ItemFormScreen.tsx`, `mobile/src/screens/ItemDetailScreen.tsx`)**:
  - Added `fetchSiteConfig` and `cardEasterEggs` to `useVaultStore`, dynamically fetching `/api/config/site` from the connected server (with `DEFAULT_CARD_EASTER_EGGS` fallback).
  - Wired `ItemFormScreen` to use fetched `cardEasterEggs` and `getRandomEggIndex` whenever "Other" is selected in the network picker.
  - Initialized `fallbackIndex` from `payload.fallbackBrand` when editing existing cards.
  - Persisted `fallbackBrand` in `unencryptedPayload` when saving "Other" cards.
  - Passed `fallbackBrand` to `ItemPreviewCard` in `ItemDetailScreen.tsx`.

### 📋 What's Planned Next
- Work on Issue #5: Swipe gesture to flip credit cards.
- Test and verify across platforms.

---

## Previous Session: Remove Redundant Card Network from Detail Views (Issue #4) (2026-09-11) · Branch: `dev`

### ✅ What Was Done

#### 1. Removed Redundant Card Network Row Across All Detail Views
- **Rationale**: The visual card preview (`Interactive3DCard` / `DetailedCardVisual`) already dynamically detects and displays the card network logo/insignia (Visa, Mastercard, Amex, Discover, RuPay). A separate text row with copy button in item detail views was redundant and added clutter.
- **Mobile Detail View (`mobile/src/screens/ItemDetailScreen.tsx`)**:
  - Removed `Card Network` `FieldRow` from the `CARD DETAILS` group.
  - Adjusted `hasDivider` on `Cardholder Name` and `Card Number` to maintain clean borders.
  - Cleaned up unused `detectCardBrand` import.
- **Web Detail View (`src/app/vault/page.tsx`)**:
  - Removed `Network` `DetailRow` from the `CARD DETAILS` group.
- **Extension Detail View (`extension/src/popup/VaultScreen.tsx`)**:
  - Removed `Network` `DetailRow` from the `CARD DETAILS` group.
- **Preserved in Edit Forms**:
  - Maintained card brand selection and auto-detection in edit forms (`ItemFormScreen.tsx`, `NewEntryDialog.tsx`, `NewEntryForm.tsx`) per user specifications.

### 📋 What's Planned Next
- Work on Issue #5: Swipe gesture to flip credit cards.
- Work on Issue #7: Dynamic 'Other' category with rotating archetype names.

---

## Previous Session: Animated Cipher Scramble Text Cascade on Web (Issue #6) (2026-09-11) · Branch: `dev`

### ✅ What Was Done

#### 1. Reusable Animated Cipher Scramble Text Component (`src/components/ui/CipherScrambleText.tsx`)
- Created `CipherScrambleText.tsx` matching the mobile app's mechanical cipher cascade (`mobile/src/screens/GeneratorScreen.tsx`):
  - **Balanced Character Pools**: Scramble draws uniformly from 4 distinct pools (lowercase, uppercase, digits, symbols) at 25% distribution.
  - **Progressive Left-to-Right Locking**: Resolves over 14 frames at 22ms intervals (~308ms total animation).
  - **Dynamic Syntax Color Highlighting**: Letters, digits, and symbols carry syntax colors during both the scramble phase and final locked state (rose for symbols, amber for digits, sky for uppercase, neutral for lowercase).
  - **Mode-Specific Variations**: Supports `pin` (digit-only scramble with amber tracking) and `passphrase` (lowercase word scramble with amber separator preservation).
  - **Separator Preservation**: Word separators (`-`, `_`, `.`, ` `) are locked immediately to preserve readable structure during generation.
  - **Static Context Resilience**: Provided `animate?: boolean` prop (used in history drawers/rows) to prevent unwanted scrambles on initial drawer render.
  - **Accessibility**: Preserves `aria-label={value}` for screen reader compatibility.

#### 2. Site-Wide Generator Integration
- **Vault Generator Page (`src/app/vault/generator/page.tsx`)**:
  - Replaced static character loop with `CipherScrambleText`.
  - Added 360° spring-like cubic bezier rotation to `RefreshCw` icon on regeneration.
  - Added global `Cmd+G` / `Ctrl+G` keyboard shortcut for rapid password regeneration (ignored when focused in inputs/textareas).
  - Disabled animations on past history rows (`animate={false}`).
- **Standalone Public Generator Page (`src/app/generator/page.tsx`)**:
  - Integrated `CipherScrambleText` and `triggerKey` increment on regeneration.
  - Added 360° rotation on `RefreshCw` icon and `Cmd+G` / `Ctrl+G` shortcut.
- **In-Vault Quick Generator Drawer (`src/app/vault/page.tsx`)**:
  - Replaced inline character colorizer in `PasswordGen` with `CipherScrambleText` and spinning refresh button.
- **New Entry Creation Dialog (`src/components/vault/NewEntryDialog.tsx`)**:
  - Replaced inline character colorizer in `PasswordGenerator` with `CipherScrambleText` and spinning refresh button.

### 📋 What's Planned Next
- Work on next issues (e.g. Issue #1 card network cleanup, Issue #2 card flip, Issue #4 others category plan).

---

## Previous Session: Apple-Grade 3D Animations, Folder Dynamics & Motion Suite (2026-09-11) · Branch: `feature/fluid-item-transitions`

### ✅ What Was Done

#### 1. Interactive 3D Vault Card with Holographic Glare & 3D Flip (`mobile/src/components/Interactive3DCard.tsx`, `ItemPreviewCard.tsx`)
- Created `Interactive3DCard.tsx` with Reanimated gesture-driven 3D physics:
  - **3D Touch Parallax Tilt**: Tracks user finger touch across the card surface (`perspective: 1200, rotateX, rotateY, scale: 1.025`). Card tilts smoothly toward touch and springs back to neutral with damped spring on release.
  - **Dynamic Specular Glare (Holographic Sheen)**: Sweeping diagonal translucent light beam whose translation and opacity move proportionally with the tilt angle.
  - **True 3D 180° Card Flip**: Flips between Front and Back using Reanimated `rotateY` (`0deg -> 180deg`) and synchronized opacity handoff at $90^\circ$ for zero glitch across all Android versions.
- Added **Realistic Payment Card Back Visual** (`CreditCardBackVisual`):
  - Matte black magnetic stripe across top with gloss reflection.
  - White signature panel with cardholder script signature and dynamic CVV security code.
  - Holographic security seal, Zero-Knowledge AES-256-GCM watermark, and client-side encryption notice.
  - Interactive "Flip Card" pill button.

#### 2. Apple-Style Folder Dynamics & Accordion (`mobile/src/components/AnimatedFolderRow.tsx`, `VaultListScreen.tsx`)
- Replaced static icon swap in `VaultListScreen.tsx` with dedicated `AnimatedFolderRow.tsx`:
  - **Spring Chevron Rotation**: Smooth rotation from $0^\circ$ (collapsed) to $90^\circ$ (expanded) with damped spring physics, exactly like macOS Finder / iOS Files.
  - **3D Folder Flap Tilt**: Folder icon tilts open in 3D perspective (`rotateX: -18deg, scale: 1.05`) when opened.
  - **Accordion Subtree**: Subfolder child rows animate in and out with Reanimated `FadeInUp.duration(160)` / `FadeOut.duration(120)` to eliminate layout snapping.
  - **Tactile Row Press**: Spring depression on touch (`scale: 0.985`).

#### 3. Fluid Staggered List Loading & Shimmer Skeleton (`mobile/src/components/AnimatedListItem.tsx`, `VaultSkeletonLoader.tsx`)
- Created `AnimatedListItem.tsx`:
  - Staggered cascade entrance: `entering={FadeInDown.delay(Math.min(index, 12) * 35).springify().damping(16).mass(0.6)}`.
  - Items slide up smoothly from $+18\text{px}$ with opacity $0 \to 1$.
  - Integrated into `VaultFilteredScreen.tsx` FlatList and `VaultListScreen.tsx` favorites grid / recent items.
- Created `VaultSkeletonLoader.tsx`:
  - Shimmering placeholder cards with animated opacity wave loop during vault fetch/decryption.

#### 4. Expanded Screen Navigation Transitions & Background Deck Recess (`itemTransitions.ts`, `MainTabs.tsx`, `TransitionSelectModal.tsx`)
- Added **Apple-Style Background Deck Recess** in `MainTabs.tsx`:
  - Wrapped `MainTabs` in an `Animated.View` powered by `useCardAnimation()` from `@react-navigation/stack`.
  - When an item screen (`ItemDetail`, `ItemForm`) is pushed, `MainTabs` smoothly scales down to $0.93$, translates up by $-10\text{px}$, rounds top corners to $22\text{px}$, and dims to $0.65$ opacity over a black backdrop.
- Added 3 new high-impact transitions in `itemTransitions.ts` (now 9 total options):
  1. **Apple Fold Deck (`appleFoldDeck`)**: Signature Apple modal sheet with 3D bottom perspective fold and settle.
  2. **3D Cube Turn (`cubeTurn`)**: Perspective 3D cube turn with edge-anchored rotation and dynamic scale.
  3. **Elastic Spring Pop (`elasticPop`)**: High-tension center spring pop with playful overshoot.
- Updated `TransitionSelectModal.tsx` and `mobile/src/lucide.d.ts` with icons (`Folder`, `Box`, `Zap`), tags, and instant testing.

#### 5. Tactile 3D Micro-Interactions (`VaultListScreen.tsx`, `ItemDetailScreen.tsx`, `UnlockScreen.tsx`)
- **Interactive 3D FAB (`Interactive3DFab`)**:
  - The `+` FAB on `VaultListScreen` rotates $0^\circ \to 45^\circ$ on press with spring physics, paired with tactile scale ($1.0 \to 0.9 \to 1.0$) and elevated shadow glow.
- **Favorite Star Spring Burst (`AnimatedFavoriteButton`)**:
  - In `ItemDetailScreen.tsx`, tapping favorite triggers a high-velocity spring sequence (`scale: 1.0 -> 1.45 -> 0.9 -> 1.0`, rotation $-18^\circ \to 10^\circ \to 0^\circ$).
- **Animated Copy Button & Floating Toast (`AnimatedCopyButton`, `floatingCopiedPill`)**:
  - Tapping copy bounces the copy icon and displays a sleek animated floating pill ("Copied to clipboard") with `FadeInUp`/`FadeOut`.
- **Biometric Lock 3D Breathing Pulse (`UnlockScreen.tsx`)**:
  - In `UnlockScreen.tsx`, the lock logo box has continuous 3D breathing pulse (`scale: 1.0 -> 1.05 -> 1.0`, perspective tilt $\pm 5^\circ$).

#### 6. Android Reanimated Crash Fix (`AnimatedFolderRow.tsx`, `Interactive3DCard.tsx`)
- **Resolved Fatal `stod: no conversion` Crash**:
  - Identified crash cause: `withSpring(...)` was invoked directly inside a template string (`${withSpring(...)}deg`) inside `useAnimatedStyle` in `AnimatedFolderRow.tsx`.
  - Reanimated's native C++ core failed when parsing `"[object Object]deg"` with `std::stod`.
  - Replaced with Reanimated `interpolate(flapTilt.value, [0, 1], [0, -18])` and `interpolate(flapTilt.value, [0, 1], [1, 1.05])`.
- **Hardened 3D Card Interactivity & Touch Resilience (`Interactive3DCard.tsx`)**:
  - Added an auto-reset safety timeout (700ms) to ensure the card always resets to flat orientation if a gesture or vertical scroll cancels touch events mid-gesture.
  - Added `onResponderRelease` and `onResponderTerminate` handlers to prevent tilt sticking when scrolling parent views.
- **Verification on Physical Device**:
  - Cleared ADB logcat and verified zero runtime exceptions across screen navigations, folder expansions, card 3D tilts, card flips, and star burst animations.

#### 7. Premium Motion & Realistic Micro-Interaction Overhaul (Completed)
- **Favourite Star Magnetic Click (`ItemDetailScreen.tsx`)**:
  - Removed artificial rotation and exaggerated multi-bounce sequence.
  - Replaced with tactile physical "Magnetic Click": fast squeeze to $0.84 \to$ crisp micro-pop to $1.15 \to$ settles precisely at default scale $1.0$ with high damping.
  - Integrated parallel subtle amber ambient bloom halo ($22\%$ opacity) behind the star.
- **Physical Ink Stamp Copy Button (`ItemDetailScreen.tsx`)**:
  - Replaced lingering bounce with physical "Ink Stamp": quick compress to $0.82 \to$ immediate high-damped return directly to $1.0$ with zero overshoot.
- **Realistic Ambient Depth Shadow & Rim Light for 3D Card (`Interactive3DCard.tsx`)**:
  - Completely stripped out synthetic holographic glare beam stripes and glare overlays.
  - Added natural ambient cast shadow layer beneath the card that shifts dynamically opposite to tilt angle (mimicking physical directional light).
  - Added dynamic $1\text{px}$ rim light border that brightens from $0.06 \to 0.16$ opacity on touch/tilt.
  - Reduced max tilt angles from $12^\circ / 10^\circ$ to natural $8^\circ / 6^\circ$ with heavier mass spring physics.
- **Folder Lift & Smooth Icon Cross-Dissolve (`AnimatedFolderRow.tsx`)**:
  - Reined in over-dramatic $-18^\circ$ flap tilt to a subtle, natural $-8^\circ$ lift.
  - Replaced abrupt icon snap with a smooth Reanimated opacity cross-dissolve between `Folder` and `FolderOpen`.
- **Sleek Minimal Fade-In & Non-Bouncy Layout Transition (`AnimatedListItem.tsx`, `VaultSkeletonLoader.tsx`)**:
  - Replaced bouncy vertical `FadeInUp` spring with pure, sleek `FadeIn.duration(140)` and non-bouncy linear layout transition (`LinearTransition.duration(150)`).
  - Capped micro-stagger strictly to the first 5 visible items (`index < 5 ? index * 14 : 0`), eliminating scroll-induced pop-in latency in FlatLists.
  - Upgraded `VaultSkeletonLoader` with silky SVG linear gradient shimmer wave sweeps across skeleton bones.
- **Dignified Unlock Screen Security Halo (`UnlockScreen.tsx`)**:
#### 8. App-Wide Premium Refinements & Micro-Interactions (Completed)
- **Apple-Grade Haptic Reanimated Switch (`CustomSwitch.tsx`)**:
  - Replaced legacy React Native `Animated` with Reanimated 3 UI-thread springs.
  - Added authentic Apple thumb squish and stretch (`scaleX: 1.14, scaleY: 0.94` while pressed/traveling), snapping cleanly into resting position (`scaleX: 1.0`) with calibrated spring (`damping: 18, stiffness: 260`).
  - Added smooth interpolated track background and border color transitions.
- **Progressive Spring Liquid Filling for Password Strength (`PasswordStrengthBar.tsx`)**:
  - Replaced abrupt segment color cuts with progressive spring width fills using staggered delay (`index * 35ms`).
  - Smooth label and color transitions as entropy increases or decreases when typing passwords.
- **Mechanical Tactile Generator Screen (`GeneratorScreen.tsx`)**:
  - Created `AnimatedRegenerateButton` with $360^\circ$ spring spin and tactile press depression on the `RefreshCw` icon.
  - Replaced awkward `FadeInUp` falling text with `CipherScrambleOutput`: on regeneration or seed change, characters rapidly scramble through randomized cipher characters and lock in sequentially from left to right over ~260ms.
  - Balanced scramble across 25% symbols, 25% digits, 25% uppercase, and 25% lowercase, dynamically styled in their respective syntax colors (rose pink for symbols, gold amber for digits, cyan blue for uppercase, and silver white for lowercase) during the scramble animation.
  - Upgraded mode tabs, copy button, length presets, and step counters (`-`/`+`) with `PressableScale` tactile touch.
- **TOTP Continuous Countdown Ring & Digit Refresh (`TotpCode.tsx`, `AuthenticatorScreen.tsx`)**:
  - Replaced 1-second stepped jumps with continuous, liquid smooth countdown ring draining via Reanimated animated props.
  - Added soft heartbeat pulse when $\le 5$ seconds remain to alert the user naturally without alarmist flashing.
  - Added digit refresh cascade (`FadeInUp.duration(160)`) on token cycle and wrapped cards in `PressableScale`.
  - Added `AnimatedListItem` staggered entrance to Authenticator screen tokens.
- **Item Detail Screen & Clean Password Reveal (`ItemDetailScreen.tsx`)**:
  - Removed artificial animated eye button and vertical sliding text on password reveal, restoring original clean, direct, instant toggle.
  - Added animated accordion roll-down (`FadeInUp.duration(160)` / `FadeOut.duration(120)`) for password history.
- **Tactile FAB Button & Trash Spring Transitions (`VaultListScreen.tsx`, `VaultFilteredScreen.tsx`, `TrashScreen.tsx`)**:
  - Replaced awkward $45^\circ$ "X" rotation on the `+` FAB with authentic button depression (`scale: 0.92, translateY: 2`).
  - Added `PressableScale` to `VaultFilteredScreen.tsx` FAB.
  - Wrapped Trash items in `AnimatedListItem` for fluid delete, restore, and list reflow transitions.
- **Android 14/15 Native Predictive Back System Gesture Bridge (`PredictiveBackModule.kt`, `predictiveBack.ts`, `PredictiveBackWrapper.tsx`, `ItemDetailScreen.tsx`, `ItemFormScreen.tsx`)**:
  - Enabled `android:enableOnBackInvokedCallback="true"` in `AndroidManifest.xml`.
  - Implemented custom Kotlin module `PredictiveBackModule.kt` and `PredictiveBackPackage.kt` registered in `MainApplication.kt`, hooking Android 14+ (`API 34+`) `OnBackAnimationCallback` to intercept hardware edge bezel back swipes (`onBackStarted`, `onBackProgressed`, `onBackInvoked`, `onBackCancelled`).
  - Bridged progress ($0.0 \to 1.0$), touch coordinates, and swipe edge direction directly into React Native via `RCTDeviceEventEmitter`.
  - Created `usePredictiveBack` hook in `predictiveBack.ts` with navigation `focus` and `blur` lifecycle guards: automatically enables the native interceptor only when child screens are active, and disables on blur/unmount so the root screen (`MainTabs`) leaves predictive back unintercepted, allowing the Android OS to display the native exit-to-launcher preview.
  - Created Reanimated `PredictiveBackWrapper.tsx` driving GPU scale down ($1.0 \to 0.88$), corner rounding ($0 \to 26\text{px}$), edge translation, and fade out on swipe with finger tracking.
  - Wrapped `ItemDetailScreen` and `ItemFormScreen` in `PredictiveBackWrapper`, preserving unsaved note alerts and safe navigation.

#### 9. Transition Alignment & Folder Predictive Back Navigation (`RootNavigator.tsx`, `itemTransitions.ts`, `predictiveBack.ts`, `PredictiveBackWrapper.tsx`, `VaultFilteredScreen.tsx`, `FolderManagerScreen.tsx`)
- **Eliminated Transition Conflicts & Double-Animation**:
  - Diagnosed root conflict: React Navigation's JS pan gesture handler (`gestureEnabled: true`) was fighting Android's native `OnBackAnimationCallback` on bezel swipes, and stack close interpolators were running on top of already completed Reanimated gestures.
  - Set `gestureEnabled: false` on `ItemDetail`, `ItemForm`, `VaultFiltered`, and `FolderManager` in `RootNavigator.tsx`, ensuring the native OS gesture exclusively drives the back motion.
  - In `predictiveBack.ts`, sequenced `progress.value = withTiming(1, { duration: 80 })` to complete the visual preview first before calling `runOnJS(doExit)()`, eliminating exit jitter.
  - In `itemTransitions.ts`, set fast $80\text{ms}$ timing close spec and `gestureEnabled: false` on `predictiveBack`, while preserving unique entry styles on push.
- **Extended Predictive Back to Folder Navigation**:
  - Wrapped `VaultFilteredScreen.tsx` in `<PredictiveBackWrapper navigation={navigation}>`: navigating into custom folders or nested subfolders now supports real-time bezel swipe preview returning to parent views.
  - Wrapped `FolderManagerScreen.tsx` in `PredictiveBackWrapper` with a modal-aware `onBack` handler (dismissing creation, rename, or deletion dialogs before screen exit).
- **Transparent Floating Wrapper Surface (`PredictiveBackWrapper.tsx`)**:
  - Replaced solid `#000000` wrapper container background with `transparent`, and assigned `colors.bg` with rounded corner clipping to the inner card. When swiping from the bezel, the underlying vault screen is cleanly visible beneath the floating card.
- **Removed Debug Logs (`PredictiveBackModule.kt`)**:
  - Stripped all debug `Log.d` statements per repository hygiene rules.

#### 10. Predictive Back System Priority + Transition Simplification (`PredictiveBackModule.kt`, `itemTransitions.ts`, `RootNavigator.tsx`, `vaultStore.ts`, `SettingsScreen.tsx`)
- **Root Fix — `PRIORITY_OVERLAY`**:
  - Identified the real root cause: `OnBackInvokedDispatcher.PRIORITY_DEFAULT` (value 0) allows Android to show its own window-scale preview animation alongside our custom Reanimated one — causing the "system animation first, then app animation" double-play.
  - Changed to `OnBackInvokedDispatcher.PRIORITY_OVERLAY` (value 1,000,000): our callback now exclusively owns the back gesture. Android's built-in scale-down window preview is fully suppressed.
- **Single Hardwired Transition — Vault Depth Lift**:
  - Stripped `itemTransitions.ts` from 949 lines (10 transition variants + metadata) down to 112 lines: single `depthLift` spec and interpolator only.
  - Removed `ItemTransitionType` union, `ITEM_TRANSITIONS_METADATA` array, and `getItemTransitionConfig(type)` parameter — function is now `getItemTransitionConfig()` with no args.
  - Hardwired `gestureEnabled: false` in the config itself so no screen-level override is needed.
- **Store Cleanup (`vaultStore.ts`)**:
  - Removed `itemTransition` state field, `setItemTransition` action, `ItemTransitionType` import, and the `AsyncStorage.getItem("@vaultr/item_transition")` read from `initSession`.
- **Settings Cleanup (`SettingsScreen.tsx`)**:
  - Removed the "EXPERIENCE & MOTION" settings section (transition picker row + `TransitionSelectModal` reference).
  - Removed all related imports (`ITEM_TRANSITIONS_METADATA`, `TransitionSelectModal`), state (`transitionModalVisible`), and memos (`currentTransitionMeta`).
- **Deleted `TransitionSelectModal.tsx`** — entire file removed.
- **0 TypeScript errors** confirmed after all changes.

#### 11. Native Release APK Build & Device Installation (`vaultr-v0.2.9-release.apk`)
- **Compiled Native Android Release Bundle**:
  - Ran `.\gradlew.bat assembleRelease` to compile Kotlin changes (`PredictiveBackModule.kt` `PRIORITY_OVERLAY`) into native binaries.
  - Successfully produced `vaultr-v0.2.9-release.apk` (146MB) with all bundled assets and JS offline bundle.
- **Installed onto Physical Device (`RZCY40QN1EW`)**:
  - Streamed installation via `adb -s RZCY40QN1EW install -r`.
  - Launched app activity `com.vaultr.mobile/.MainActivity` (PID active and verified).

#### 12. Direct Vault Depth Lift Alignment & Shrink Elimination (`PredictiveBackWrapper.tsx`, `MainTabs.tsx`, `predictiveBack.ts`)
- **Eliminated Active Screen Horizontal Shrink (`PredictiveBackWrapper.tsx`)**:
  - Replaced the hardcoded Android-style window shrink (`scale: [1, 0.88]`, `translateX: [0, 34]`, `borderRadius: [0, 26]`) with the authentic **Vault Depth Lift** transition curve:
    - Vertical depth slide: `translateY: [0, height * 0.22]`
    - Receding scale: `scale: [1, 0.76]`
    - Smooth opacity fade: `opacity: [1, 0]`
    - Zero horizontal shift (`translateX: 0`), zero corner morphing (`borderRadius: 0`).
- **Eliminated Background Screen Deck Shrink (`MainTabs.tsx`)**:
  - Removed `animatedContainerStyle` deck recess from `MainTabs` (`scale: [1, 0.93]`, `borderTopLeftRadius: 22`), eliminating the frozen shrunken background card during native back gestures.
- **Fixed Snap-Back Glitch Before Screen Exit (`predictiveBack.ts`)**:
  - Prevented premature resetting of `progress.value = 0` inside `onPredictiveBackInvoked`, ensuring the screen stays completely faded out while `navigation.goBack()` cleanly unmounts it with zero flicker or second animation.
- **Rebuilt & Installed Release APK on Device (`RZCY40QN1EW`)**:
  - Compiled release bundle with `./gradlew.bat assembleRelease` (3m 36s).
  - Streamed install via ADB and started app activity (PID `13698`).

#### 13. Distinct Folder vs Item Transitions & Transparent Stack Hierarchy (`itemTransitions.ts`, `RootNavigator.tsx`, `PredictiveBackWrapper.tsx`, `predictiveBack.ts`, `VaultFilteredScreen.tsx`, `FolderManagerScreen.tsx`)
- **Previous Screen Visibility During Back Gesture**:
  - Identified why the previous page didn't show during back gestures: `Stack.Navigator` and `CardContainer` had opaque `cardStyle: { backgroundColor: colors.bg }`, blocking the underlying screen from view until the card was fully unmounted.
  - Configured `cardStyle: { backgroundColor: "transparent" }` across the Stack and transition resolvers with `detachPreviousScreen: false`. As either item cards or folder screens translate during back gestures, the previous page is rendered and visible directly underneath.
- **Differentiated Folder vs Item Transitions**:
  - **Folders (`VaultFilteredScreen`, `FolderManagerScreen`)**: Differentiated to pure **Horizontal Slide (Drill-Down)**. Swiping from the left bezel slides the folder horizontally off-screen to the right (`translateX: 0 -> screenWidth`) at 100% scale with a subtle left-edge divider line, smoothly revealing the parent folder or vault list underneath in real time.
  - **Items (`ItemDetailScreen`, `ItemFormScreen`)**: Dedicated to **Vault Depth Lift**. Slides down vertically (`translateY: 0 -> height * 0.22`) and recedes into depth (`scale: 1.0 -> 0.76`) with dim overlay fade, revealing the vault list directly beneath the receding card.
- **Eliminated End-of-Animation Lag**:
  - In `predictiveBack.ts`, `onPredictiveBackInvoked` immediately invokes `runOnJS(doExit)()` in the same frame as `progress.value = withTiming(1, { duration: 160 })`, running the navigation pop and completion curve concurrently.
  - Switched `close` transition spec in `itemTransitions.ts` from a lagging 250ms spring to a 160ms cubic timing curve, eliminating the post-gesture stutter/pause.
- **Rebuilt & Deployed Release APK on Device (`RZCY40QN1EW`)**:
  - Compiled release bundle with `.\gradlew.bat assembleRelease` (2m 52s).
  - Streamed install via ADB and started app activity (PID `23908`).

#### 14. Predictive Back Focus Scoping & Event Isolation (`predictiveBack.ts`)
- **Resolved Multi-Screen Pop Bug (Item Back Hitting Folder)**:
  - Root Cause: `DeviceEventEmitter` broadcasts globally across the app. When an item was opened inside a folder, both `VaultFilteredScreen` (parent) and `ItemDetailScreen` (child) were mounted and listening for `onPredictiveBackInvoked`. Swiping back on the item triggered `navigation.goBack()` in both listeners simultaneously, popping both the item and the folder.
  - Fix: Scoped `usePredictiveBack` directly to `useIsFocused()`. The moment an item opens over a folder, the folder's `useEffect` cleanup immediately removes its `DeviceEventEmitter` listeners.
  - Added defensive guards: `doExit()` verifies `navigation.isFocused()` and `isActive.value` before triggering any navigation pop.
- **Rebuilt & Deployed Release APK on Device (`RZCY40QN1EW`)**:
  - Compiled release bundle with `.\gradlew.bat assembleRelease` (4m 44s).
  - Streamed install via ADB and started app activity (PID `28538`).

### 📋 Planned Next Steps
1. **User Testing on Device** (`RZCY40QN1EW`):
   - **Test Item Inside Folder Back**:
     - Navigate into any folder (e.g. Work/Finance) -> tap an item to open `ItemDetailScreen`.
     - Bezel swipe back from the item: verify ONLY the item closes (Vault Depth Lift), leaving you cleanly inside the folder screen.
     - Bezel swipe back from the folder: verify the folder slides horizontally to the right, returning you to the main vault list.
   - **Test Direct Item Back**:
     - Open an item from the main vault list -> bezel swipe back: verify clean single-step exit.
2. **Merge Branch & Version Bump**:
   - Once user confirms smooth experience, merge `feature/fluid-item-transitions` into `dev`.
   - Suggest version bump (e.g. `0.3.0` milestone).

---

## Current Session: Cross-System Parity & Ecosystem Alignment Overhaul (2026-09-11)

### ✅ What Was Done

#### 1. Core Types & Universal Helpers (`packages/core/`)
- **Canonical Payload Interfaces (`packages/core/src/types.ts`)**:
  - Expanded `DecryptedLoginPayload`, `DecryptedCardPayload`, `DecryptedAddressPayload`, `DecryptedProfilePayload`, and `DecryptedNotePayload` to include `entryNotes`, `customFields`, `fields`, and `attachments`.
  - Added `passwordHistory?: string[]` to login payload.
  - Added `cardBrand?: string`, `pin?: string`, `expiry?: string`, and `cardName?: string` to card payload.
  - Defined canonical `DecryptedPayload`, `CustomFieldEntry`, and `AttachmentMetadata` types.
  - Exported universal `detectCardBrand` helper from `@vaultr/core` to eliminate divergent inline brand regex across Web, Mobile, and Extension.
- **Universal Importer Mapping (`packages/core/src/importer.ts`)**:
  - Added `dob` and `idNumber` to `ParsedImportItem["payload"]`.
  - Mapped `dob`, `idNumber`, `full_name`, `email`, and `phone` in generic CSV parsing.
  - Mapped `dob` (date of birth) and `idNumber` (SSN/passport/license) in Bitwarden JSON identity parsing.

#### 2. Prevented Silent Data Loss & Enforced Editor Parity
- **Mobile Edit Screen (`mobile/src/screens/ItemFormScreen.tsx`)**:
  - **Address `line2`**: Added state and dedicated `"Apartment, Suite, Unit"` text input with `"Apt 4B (optional)"` placeholder. Stopped hardcoding `line2 = ""` on save.
  - **Profile `dob` & `idNumber`**: Added state and dedicated inputs for `"Date of Birth"` (`YYYY-MM-DD`) and `"ID / Passport No."` (`e.g. DL-12345678`). Loaded and persisted to `unencryptedPayload.dob` and `idNumber`.
  - **Password History**: Tracked initial password and preserved/appended previous passwords to `passwordHistory` on password change (keeping last 5 entries).
  - **Dual-Key Custom Fields**: Saved both `key` and `name` properties to prevent field label loss across web/mobile readers.
  - Passed `line2`, `dob`, and `idNumber` directly into `<ItemPreviewCard>`.
- **Web Primary Editor (`src/components/vault/NewEntryDialog.tsx`)**:
  - Added `passwordHistory` preservation and appending when editing a login entry.
- **Web Quick-Entry Modal (`src/app/vault/page.tsx`)**:
  - Added `cardholderName`, `expMonth`, `expYear`, and auto-detected `cardBrand` on card saves.
- **Browser Extension Editor (`extension/src/popup/NewEntryForm.tsx`)**:
  - Added card brand auto-detection with visual badge preview.
  - Split expiry input into canonical `expMonth` and `expYear`.
  - Saved `cardholderName` dual-key alongside `cardName`.
  - Added `passwordHistory` preservation and appending on password changes.
  - Saved dual-key `key` and `name` in `customFields`.

#### 3. Cross-Platform Detail Displays & Robust Fallbacks
- **Mobile Detail View (`mobile/src/screens/ItemDetailScreen.tsx`)**:
  - **Address Section**: Supported `payload.street || payload.line1` and added dedicated `Apartment / Suite` row for `payload.line2`.
  - **Personal Identity Section**: Supported `payload.fullName || (firstName + lastName)`. Added dedicated rows for `Date of Birth` and maskable `ID / Passport No.`.
  - **Card Section**: Supported `payload.cardholderName || payload.cardName`. Added dedicated `Card Network` row displaying `payload.cardBrand || detectCardBrand()`.
  - **URLs Section**: Added `payload?.urls?.[0]` fallback.
  - **Note Header**: Renamed section header from `SECURE NOTE` to `NOTE CONTENT`.
- **Browser Extension Panel (`extension/src/popup/VaultScreen.tsx`)**:
  - **Custom Fields Display**: Implemented full `CUSTOM FIELDS` section with masked values for `hidden` types and 1-tap copy.
  - **Card Details**: Added `cardholderName || cardName` fallback, `cardBrand` network row, and split `expMonth / expYear` expiry fallback.
  - **Address Details**: Added `line1 || street` fallback.
  - **Profile Details**: Added `fullName || (firstName + lastName)` fallback.
  - **Note Title**: Renamed section title from `SECURE NOTE` to `NOTE`.
- **Web Detail View (`src/app/vault/page.tsx`)**:
  - Added `data.line1 || data.street` fallback in Street Address section.

#### 4. Mobile Decrypted CSV Export Parity (`mobile/src/screens/settings/DataScreen.tsx`)
- Expanded exported CSV schema from 9 basic login columns to 24 universal columns:
  `folder,favorite,type,name,notes,login_username,login_password,login_uri,login_totp,card_number,cardholder_name,expiry,cvv,pin,address,city,state,zip,country,full_name,email,phone,dob,id_number`
- Export now preserves cards, addresses, identities, TOTP secrets, and notes with proper CSV escaping, matching `@vaultr/core` importer specifications for 100% roundtrip fidelity.

#### 5. Verification & Edge Case Hardening
- Fixed RuPay vs Discover prefix collision in `detectCardBrand` (`packages/core/src/types.ts`, `mobile/src/components/ItemPreviewCard.tsx`, `src/components/vault/DialogPreviews.tsx`).
- Enabled explicit `card`, `address`, and `profile` template detection from `type` column in `packages/core/src/importer.ts`.
- Preserved `favorite` flag across CSV and Bitwarden imports in `packages/core/src/importer.ts` and `src/app/settings/data/page.tsx`.
- Successfully verified Next.js 16.2.2 production build (80 routes, 0 errors) and Browser Extension production webpack build (0 errors).

### 📋 Planned Next Steps
1. **Version Bump**:
   - Propose version bump to `0.3.0` (MAJOR milestone) across `packages/core/src/version.ts`, `package.json`, `mobile/package.json`, `mobile/app.json`, and `extension/manifest.json`.
2. **Pull Request & Main Merge**:
   - Open Pull Request from `dev` to `main` and merge upon user confirmation.

---

## Current Session: Mobile Secure Notes Overhaul & Detail View Modernization (2026-09-10)

### ✅ What Was Done

#### 1. Mobile Private Notes Alignment & Editability (GitHub Issue #1)
- **Detail View Repositioning & Renaming (`mobile/src/screens/ItemDetailScreen.tsx`)**:
  - Renamed section header from `SECURE NOTE` to `PRIVATE NOTES` for non-note templates (`!isNoteTemplate`) to eliminate confusion with standalone note items.
  - Relocated Private Notes block from near the top to the bottom of the item detail layout (below Custom Fields and File Attachments, right above item metadata/history).
  - Added an inline `EDIT` button with `Edit2` icon in the card header next to `COPY` that navigates directly to `ItemFormScreen` with the item loaded.
- **Mobile Edit Mode Field (`mobile/src/screens/ItemFormScreen.tsx`)**:
  - Added a dedicated multi-line `Private Notes` text input with placeholder `"Optional private notes…"` (matching web `NewEntryDialog.tsx`) for non-note templates.
  - Bound directly to `entryNotes` and `setEntryNotes`, seamlessly saving to `unencryptedPayload.entryNotes` across the database, web, and mobile.
- **Branch & PR Workflow Rule (`AGENTS.md`)**:
  - Added Section 6 formally documenting the `dev` branch and GitHub Pull Request workflow before merging into `main`.

#### 1. Bumped Mobile Version to 0.2.9 (Build 2026.09.10 · versionCode 9)
- **Mobile Manifests & Android Build Config**:
  - `mobile/package.json`: Bumped version to `0.2.9`.
  - `mobile/app.json`: Bumped version to `0.2.9`, incremented `versionCode` from 8 to `9`.
  - `mobile/android/app/build.gradle`: Incremented `versionCode` to `9`, updated `versionName` to `"0.2.9"`.
- **Core Version Synchronization**:
  - `packages/core/src/version.ts`: Added `VAULTR_MOBILE_VERSION = "0.2.9"` and updated `getAppVersionString("mobile")` for platform-specific versioning without disturbing web or extension manifests.
- **Android Release Build v0.2.9 (`vaultr-v0.2.9-release.apk`)**:
  - Successfully built signed standalone release APK (`mobile/android/app/build/outputs/apk/release/vaultr-v0.2.9-release.apk`).
  - Integrated 8% shrunk app icon assets so the padlock shackle clears rounded launcher cutouts.

#### 2. Login Preview Card Favicon Enhancement & Alignment (`mobile/src/components/ItemPreviewCard.tsx`)
- **Enlarged Favicon Container & Icon**:
  - Increased `faviconBox` dimensions from 40×40 to 48×48 (`borderRadius: 13`) to achieve parity with web's 48px `SiteIcon` standard.
  - Increased `faviconImg` size from 26×26 to 32×32 with `borderRadius: 6` for smooth corner clipping.
  - Increased fallback `Globe` icon from 20 to 24 (`color="rgba(255,255,255,0.45)"`).
- **High-DPI Retina/OLED Resolution**:
  - Upgraded Google Favicon resolution query from `sz=64` to `sz=128`, rendering crisp icons across modern high-density phone displays.
  - Added dedicated Android app domain detection (`isAndroid`) to return the official Android robot head for native app credentials.
- **Improved Alignment & Aesthetics**:
  - Replaced `alignItems: "flex-start"` with `alignItems: "center"` in `login.topRow`, aligning the favicon box symmetrically with the two-line header text.
  - Wrapped header texts in `headerLeft` with `flex: 1` and `marginRight: 12`, removing fixed `maxWidth: 200` to allow natural text scaling and clean ellipsis truncation.
  - Added subtle drop shadow (`shadowOpacity: 0.35`, `elevation: 3`) and refined glassmorphic border `rgba(255, 255, 255, 0.1)`.

#### 2. Removed Redundant Detail Badge Card & Added Sleek Metadata Chips (`mobile/src/screens/ItemDetailScreen.tsx`)
- **Eliminated Redundant `badgeCard`**:
  - Removed the bulky card container positioned under `<ItemPreviewCard>`.
  - Removed duplicate item title (already clearly visible in the top navigation header).
  - Removed 48px `SiteIcon` (already prominently displayed inside the preview card).
  - Removed template badge pill (`LOGIN`, `CARD`, etc.) and single "Launch Website" button (multi-URL items access links directly in detail fields).
  - Purged all associated dead styles: `badgeCard`, `badgeCardHeader`, `itemName`, `metaRow`, `templatePill`, `templatePillText`, `folderText`, `tagsRow`, `tagBadge`, `tagBadgeText`, `launchBtn`, `launchBtnText`.
- **Introduced Minimal & Sleek `metaChipBar`**:
  - Positioned directly beneath `<ItemPreviewCard>` (or at the very top for notes).
  - Amber folder chip (`folderChip`) with `Folder` icon (`#fbbf24`) and subtle ambient background `rgba(245, 158, 11, 0.08)`.
  - Neutral dark tag chips (`tagChip`) with `Tag` icon (`#a1a1aa`) and `#18181b` surface.
  - Zero-space preservation: renders `null` when neither folder nor tags exist on the item.
- **Tablet Split-View Layout Optimization**:
  - Updated tablet condition `isSplitView && !isNoteTemplate` so note items render full-width without an empty left column where the preview card used to be.
- **Updated `mobile/src/lucide.d.ts`**:
  - Added type definitions for `Tag` and `Hash` icons to ensure clean TypeScript compilation.

#### 2. Cross-System Impact & Parity Rule Enforcement
- **`GEMINI.md` (Rule 14)** & **`AGENTS.md` (Section 5)**:
  - Enforced systematic cross-platform verification before proposing changes.
  - Mandated preserving wire format integrity (`unencryptedPayload.note` as plain string) across Web, Extension, Mobile, and PostgreSQL DB.

#### 3. Mobile Note Form Overhaul (`mobile/src/screens/ItemFormScreen.tsx`)
- **Suppressed Skeuomorphic Preview Card**:
  - Hid `<ItemPreviewCard>` when `template === "note"`, recovering over 200px of vertical space above the virtual keyboard.
- **Expansive Note Text Area**:
  - Replaced standard 80px input with `noteTextArea` (`minHeight: 240`, `fontSize: 15`, `lineHeight: 22`).
  - Added live word & character stats counter (`XX words · YY characters`).

#### 4. Living In-Place Note Editor on Detail Screen (`mobile/src/screens/ItemDetailScreen.tsx`)
- **Preview Card Removal for Notes**:
  - Suppressed `<ItemPreviewCard>` when `isNoteTemplate`, letting notes open directly to their real content.
- **Living Plain-Text Canvas**:
  - Replaced the cramped 220px read-only scrollbox with `livingNoteCanvas`:
    - Auto-growing multiline `livingNoteInput` with relaxed typography (`lineHeight: 24`, `minHeight: 250`).
    - Note footer with real-time word and character statistics and 1-tap clipboard copy action.
    - Custom fields and attachments remain fully accessible below the note canvas.
- **Header Save Action & Loading Spinner**:
  - Added `isDirty` detection comparing current edits against saved state.
  - When dirty, replaces `Edit2` in header with high-contrast "Save" pill button.
  - Displays native `ActivityIndicator` spinner during in-flight AES-256-GCM encryption and network sync via `updateItem`.
  - Shows green "SAVED" confirmation badge upon successful save.
- **Unsaved Changes Guard**:
  - Intercepts top-left navigation back button and Android hardware back button via `BackHandler` with a `vaultAlert` discard confirmation dialog.

#### 5. Fixed Header Item Name Left-Alignment Bug (`mobile/src/screens/ItemDetailScreen.tsx`)
- **Root Cause**: `styles.navTitle` had `textAlign: "center"`. When an item's title was short (e.g. "Work", "Amex"), it centered inside the remaining `flex: 1` space between the single back button on the left and the 3 action buttons on the right, appearing awkwardly centered and off-axis.
- **Fix**: Removed `textAlign: "center"` and used `marginLeft: 8, marginRight: 8`, keeping all titles consistently left-aligned right beside the back navigation arrow regardless of title length.

#### 6. Scope Refinement: Static Item Name & Content Edit Toggle (`mobile/src/screens/ItemDetailScreen.tsx`)
- Reverted item name in header and badgeCard back to static text (`item.name`), keeping in-place editing strictly scoped to the note body.
- Added top-right `Edit` / `Done` toggle button inside the content card (`noteEditToggleBtn`) to switch between selectable read mode (`noteReadView`) and multiline editing mode (`livingNoteInput`).
- When toggling `Done`, automatically persists edits via `updateItem` if dirty and returns to read mode.

---

## Current Session: Mobile UX & Production Reliability — Button Spinners & Loading States (2026-09-10)

### ✅ What Was Done

#### 1. Fixed Broken Spinners (Empty/Invisible Buttons)
- **`mobile/src/screens/UnlockScreen.tsx`**:
  - Identified root cause where `styles.spinner` was undefined in `StyleSheet`, rendering an invisible 0×0 box while unlocking.
  - Replaced broken reanimated view with native `ActivityIndicator` (dark `#09090b` on `#f4f4f5` button).
  - Cleaned up unused `spinAnim` shared value and animation effects.
- **`mobile/src/screens/AuthScreen.tsx`**:
  - Resolved undefined `styles.spinner` on primary submit button ("Sign in" / "Create account") by rendering native `ActivityIndicator`.
  - Added `isGoogleLoading` state to distinguish Google OAuth from email/password submission.
  - Added white `ActivityIndicator` and disable guard to Google Sign-In button during in-flight auth.

#### 2. Added Missing Spinners & Async Double-Submit Prevention
- **`mobile/src/screens/settings/FolderManagerScreen.tsx`**:
  - Added `submitting` state with white `ActivityIndicator` to "Create Folder" and "Save Name" (rename) modal buttons.
  - Added `deletingDisposition` state to Delete confirmation modal with proper spinners on "Keep Items" (`#09090b`) and "Delete folder and move items to Trash" (`#ef4444`).
  - Added row-level `deletingRowPath` with danger spinner on single empty folder deletion.
- **`mobile/src/components/FolderSelectModal.tsx`**:
  - Wrapped `handleCreateSubmit` in `try / finally` with `isCreating` state.
  - Rendered white `ActivityIndicator` on "Create & Select" button and disabled repeated taps.
- **`mobile/src/screens/AuthenticatorScreen.tsx`**:
  - Replaced global `assigning` boolean with `assigningTargetId` to give row-specific feedback.
  - Replaced static `ChevronRight` with accent-colored `ActivityIndicator` on the exact login row being linked.
  - Disabled "Create New Login" button and search input while assigning.
- **`mobile/src/screens/ItemDetailScreen.tsx`**:
  - Added `downloadingAttId` state to attachment rows.
  - Disabled row and swapped `ExternalLink` icon for blue `ActivityIndicator` while downloading and decrypting attachment files.
- **`mobile/src/screens/settings/DataScreen.tsx`**:
  - Added danger `ActivityIndicator` to "Export Unencrypted CSV" button while exporting.
- **`mobile/src/screens/TrashScreen.tsx`**:
  - Added `restoringAll` and `restoringId` states.
  - Rendered green `ActivityIndicator` on "Restore All" header action and individual row restore buttons.

---

## Current Session: Mobile Web-Parity — Card Type Auto-Detect & Pattern Generator (2026-09-09)

### ✅ What Was Done

#### 1. Card Brand Auto-Detection & Other Network Parity (`mobile/src/screens/ItemFormScreen.tsx` & `mobile/src/components/ItemPreviewCard.tsx`)
- **Reactive Card Brand Auto-Detect**:
  - Imported `detectCardBrand` from `ItemPreviewCard` into `ItemFormScreen`.
  - Added `isManualBrand` tracking state to distinguish user-selected overrides from auto-detected values.
  - Implemented `useEffect([cardNumber, isManualBrand])` that reactively computes and updates the card brand (Visa, Mastercard, AMEX, Discover, RuPay) as digits are typed.
  - Set `isManualBrand = true` when editing existing card items that already have a saved brand to prevent overriding stored records.
  - In `CARD_NETWORKS` modal picker, picking a network sets `isManualBrand(true)` while selecting `"Auto-detect"` clears `isManualBrand`, allowing dynamic detection to resume.
- **"Other" Network Random Easter-Egg Strings**:
  - Enabled `"Other"` network option with randomized `fallbackIndex` picking easter egg strings (`["NOPE", "BRUH", "OOPS", "VOID", "LMAO", "FAKECARD"]`), achieving full parity with web's `NewEntryDialog`.
  - Added `fallbackBrand` prop to `ItemPreviewCardProps` and passed it down to `CreditCardVisual` in `ItemPreviewCard.tsx`.
  - Rendered `fallbackBrand` in emerald accent (`#34d399`) in the card preview header when `"Other"` network is active.
- **Credit Card Preview Number Centering**:
  - Centered credit card digits horizontally across the preview canvas (`numberWrap` with `width: "100%"`, `alignItems: "center"`, `justifyContent: "center"` and `numberText` with `textAlign: "center"`).

#### 2. Pattern Generator Mode (`mobile/src/screens/GeneratorScreen.tsx`)
- **4th Generator Mode Tab**:
  - Extended `Mode` union type to `"random" | "passphrase" | "pin" | "pattern"`.
  - Added `"Pattern"` tab to the mode tab bar.
- **Pattern Template Input & Computation**:
  - Imported `generatePattern` and `PatternOptions` from `@vaultr/core`.
  - Added `patternStr` state defaulting to `"ULL-ddd-SS"`.
  - Wired `generatePattern({ pattern: patternStr })` reactively inside `currentPassword` `useMemo`.
- **Token Legend & Monospace Controls**:
  - Added `Pattern Template` monospace input card with auto-capitalization and spellcheck disabled.
  - Created a 2-column token legend grid with color-coded token badges (`L` lowercase, `U` uppercase, `d` digit, `S` symbol, `*` any random, `- / _` literal).
  - Character colorization in output display seamlessly formats patterned strings.

---

## Current Session: Architecture Hardening, Security Sanitization & Best Practices (2026-09-08)

### ✅ What Was Done

#### 1. Credential Log Sanitization & Tooling Standards
- **`src/lib/auth/verifyUser.ts`**:
  - Removed insecure `console.log` statements leaking raw session cookies and bearer headers on incoming requests into server stdout.
  - Combined `disabled` and `role` checks into a single database select from `userProfiles`, including `role` directly in `UserPayload`.
- **`extension/src/background/service-worker.ts`**:
  - Cleaned up debug logging statements from background service worker initialization and lock operations.
- **`.editorconfig`**:
  - Added root `.editorconfig` standardizing `end_of_line = lf`, `charset = utf-8`, `indent_style = space`, `indent_size = 2`, and trailing whitespace trimming monorepo-wide.
- **Android Release Build v0.2.8 (`vaultr-v0.2.8-release.apk`)**:
  - Synchronized Android `defaultConfig` to `versionCode 8` and `versionName "0.2.8"`.
  - Automated versioned APK output naming (`vaultr-v${version}-${buildType}.apk`) in Gradle.
  - Successfully built signed standalone release APK (`mobile/android/app/build/outputs/apk/release/vaultr-v0.2.8-release.apk`).
  - Synced all 19 commits to remote origin (`main -> main`).

#### 2. Distributed OTP Persistence & API Rate Limiting
- **`src/lib/rateLimit.ts`**:
  - Implemented lightweight, zero-dependency sliding-window in-memory rate limiter with automated memory cleanup.
  - Generates RFC-compliant headers (`RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`, `Retry-After`).
  - Added client IP extraction supporting `x-forwarded-for`, `cf-connecting-ip`, and `x-real-ip`.
- **`src/lib/linkOtpStore.ts`**:
  - Migrated OTP store from transient in-memory `Map` to Postgres `verification` table (`identifier = "link_password:${userId}"`).
  - Guarantees OTP continuity across serverless cold-starts, horizontal multi-container instances, and process restarts.
- **`src/app/api/settings/link-password/send-otp/route.ts` & `verify/route.ts`**:
  - Wired rate limiting guards (3 send attempts / 10m, 5 verify attempts / 10m) to stop OTP email abuse and brute-force guessing.

#### 3. S3 Upload Rollback & Data Integrity Guards
- **`src/app/api/vault/attachments/route.ts`**:
  - Wrapped S3/MinIO upload and DB row creation in a transactional rollback block: if DB insert fails or throws, `deleteAttachment(s3Key)` immediately purges the orphaned storage object.
  - Mitigated TOCTOU quota race conditions by validating quota usage right before persistence.
- **`src/app/api/admin/users/route.ts`**:
  - Replaced dynamic `require("drizzle-orm")` inside IIFE with top-level static `import { inArray, sql } from "drizzle-orm"`.
  - Populated user `lastSignInTime` dynamically from `sessionMeta` table by grouping maximum `lastActiveAt` per user.
- **`src/lib/auth/verifyAdmin.ts`**:
  - Eliminated redundant second database query on `userProfiles` by evaluating `user.role === "admin"` directly from the pre-resolved `UserPayload`.
- **`src/app/api/vault/schedule-delete/route.ts`**:
  - Added direct 1-click cancellation CTA button and link to the scheduled deletion alert email.
  - Added rate limiting protection against automated deletion triggering.
- **`src/app/api/vault/folders/route.ts`**:
  - Clarified Postgres 1-based substring indexing and nested path delimiter extraction comments.

#### 4. Vault Context, Real-Time Sync & Health Page Optimization
- **`src/context/VaultContext.tsx`**:
  - Removed client-side chunking in `batchAction`, delegating batch processing to the server.
  - Implemented instant optimistic UI updates for `batchAction` across `purge`, `trash`, `restore`, `favorite`, `unfavorite`, and `move`.
  - Hardened `emptyTrash` to fetch fresh items before computing purge list, preventing accidental deletion of restored items caused by stale state.
  - Made `customFolders` `useState` initialization SSR-safe (`typeof window !== "undefined"` guard).
  - Implemented graceful reconnect with randomized jitter on SSE `stream_timeout` events.
- **`src/app/vault/health/page.tsx`**:
  - Stabilized `useEffect` analysis dependencies using an `itemsSignature` checksum, eliminating re-analysis loops on every 3-second SSE polling cycle.
  - Added `prefixCache` memoization for HIBP k-anonymity ranges, deduplicating external API requests for shared passwords.
  - Added 100ms throttle delay between distinct HIBP API calls to comply with rate limits.

---

## Current Session: Critical Stability, Crypto Unification & Parity Hardening (2026-09-08)

### ✅ What Was Done

#### 1. Extension TypeScript & Type-Safety Resolution
- **`extension/src/popup/App.tsx` & `extension/src/popup/VaultScreen.tsx`**:
  - Resolved `string | null | undefined` to `string | undefined` type mismatches for `folder` in `handleEditTrigger` and `domain` in `SiteIcon`.
  - Extension package TypeScript check now compiles with **0 errors**.

#### 2. Vault Items Deterministic Sort Order
- **`src/app/api/vault/items/route.ts`**:
  - Added `.orderBy(desc(sql`COALESCE(${vaultItems.updatedAt}, ${vaultItems.createdAt})`))` to the GET handler.
  - Guarantees newly created and updated entries are returned consistently across all clients.

#### 3. Security Settings Clipboard Timer Hydration
- **`src/app/settings/security/page.tsx`**:
  - Replaced eager `useState` localStorage lookup (which ran before `user?.uid` resolved, defaulting to 0) with a targeted `useEffect([user?.uid])` reader.
  - Clipboard auto-clear selection now reliably reflects the user's saved preference upon page load.

#### 4. Unified Cryptographic Implementation (@vaultr/core)
- **`src/hooks/useCrypto.ts`**:
  - Consolidated Web crypto routines onto `@vaultr/core`'s canonical `deriveKey`, `encrypt`, and `decrypt` functions.
  - Eliminated parallel duplicate crypto implementation, preventing algorithmic drift across web, mobile, and browser extensions.

#### 5. SSE Real-Time Stream Resource Leak Prevention
- **`src/app/api/vault/stream/route.ts`**:
  - Enforced a 5-minute maximum connection TTL (`MAX_STREAM_TTL_MS`) with self-closing timeout handler.
  - Closes zombie interval timers and polling cycles when clients terminate abruptly without sending an abort signal (clients automatically reconnect via EventSource).

#### 6. Mobile Deep Link Token Minimization
- **`src/app/api/auth/mobile-callback/route.ts` & `mobile/src/store/vaultStore.ts`**:
  - Removed PII (`email`, `name`, `avatarUrl`) from the deep link URL string (`vaultr://auth-callback`), passing only the necessary authentication `token` and `id`.
  - Removed dummy fallback email (`google-user@vaultr.local`); the mobile app securely fetches profile attributes post-auth via `/api/me`.

#### 7. Extension Entry Form Folder & Favorite Parity
- **`extension/src/popup/App.tsx`**:
  - Aggregated existing item folders with server folders into `combinedFolders` for the folder select picker.
  - Added `favorite` state propagation through `editingItem`, `handleEditTrigger`, `handleSaveItem`, and background service worker messaging.

---

### 📋 Planned Next Steps
1. **Automated End-to-End Testing**:
   - Add integration tests for `/api/vault/stream` connection timeout and reconnect behavior.
   - Add unit tests verifying cross-platform encryption/decryption round-trip between `@vaultr/core` and web hooks.
2. **Version Bump**:
   - Bump version to `0.2.8` (PATCH) across `package.json`, `packages/core`, `extension`, and `mobile` manifests upon user confirmation.

---

## Current Session: Public Repository Standardization, README Revamp & Artifact Cleanup (2026-08-18)

### ✅ What Was Done

#### Mobile Launcher Icon & Splash Screen Standardization
- **Android Adaptive Icon Centering & Safe-Zone**:
  - Recalibrated exact mathematical visual center matrix (`translate(500, 500) scale(S) translate(-420.4, -498.8)`) on SVG source coordinates, eliminating horizontal offset.
  - Set standard 66dp safe-zone scaling ($S=0.42$) on transparent 108dp canvas for `adaptive-icon.png` and `ic_launcher_foreground.webp`, guaranteeing zero clipping on circular, squircle, and rounded-square launchers.
  - Set solid icon scaling ($S=0.48$) and round icon scaling ($S=0.46$) on `#09090b` dark background.
- **1:1 Lock Shield Splash Screen**:
  - Replaced the wide 3.3:1 horizontal text logo with the standardized 1:1 centered **VaultR Lock Shield** brand mark across all Android density buckets (`drawable-mdpi` to `drawable-xxxhdpi` at 128px to 512px) and Expo splash configuration (`mobile/assets/splash.png`), eliminating splash screen stretching.
  - Updated `mobile/app.json` to point `splash.image` directly to `./assets/splash.png`.

#### Public Repository Documentation & README Overhaul
- **`README.md`**:
  - Rebuilt complete `README.md` to official open-source standards with GitHub theme-adaptive VaultR brand assets (`<picture>` dark/light logo switcher), curated amber/emerald/obsidian badges, visual feature showcase cards with SVG illustrations (`security_0ubl.svg`, `mobile-encryption_flk2.svg`, `cloud-sync_h1ig.svg`), zero-knowledge architectural diagrams, platform capabilities matrix, Docker Compose quickstart, and monorepo structural guides.
  - Removed outdated naming, deprecated sprint links, and stale references.
- **Removed Internal Scratch & Planning Files**:
  - Deleted internal tracking files (`FLAWS_AND_IMPROVEMENTS_AUDIT.md`, `ROADMAP.md`, `CREATIVE_IDEAS.md`).
  - Replaced internal sprint terminology with professional release phrasing in `src/app/admin/content/page.tsx`.

#### .gitignore Consolidation & Secret/Artifact Protection
- **Consolidated Root `.gitignore`**:
  - Added recursive directory rules for `backups/` and `backup/` across all root and sub-packages.
  - Added protection for database exports (`*.sql.gz`, `*.sql.tar.gz`, `*.dump`) and local SQLite databases/WAL logs (`*.sqlite`, `*.sqlite3`, `*.db`, `*.db3`, `*.db-wal`, `*.db-shm`, `*.db-journal`).
  - Added recursive ignore rules for Expo (`**/.expo/`, `**/.expo-shared/`), Android build outputs (`**/.gradle/`, `**/build/`, `local.properties`, `**/.cxx/`, `*.apk`, `*.aab`), iOS artifacts (`**/ios/Pods/`, `**/ios/build/`, `*.ipa`, `*.dSYM`), and Metro cache.
  - Hardened secrets & keystore filtering: ignored all cloud service accounts (`firebase_service_account*.json`, `service-account*.json`, `google-services.json`, `GoogleService-Info.plist`), private keys/certificates (`*.key`, `*.pem`, `*.crt`, `*.pfx`, `*.p12`, `id_rsa*`, `id_ed25519*`), and release signing keystores (`*.keystore`, `*.jks`).
  - Added browser extension artifacts (`extension/dist-*/`, `extension/web-ext-artifacts/`, `*.xpi`, `*.crx`, `extension/*.zip`).
  - Added test coverage and diagnostics (`playwright-report/`, `test-results/`, `blob-report/`, `cypress/`, `.nyc_output/`, `*.log`).
  - Added OS and IDE metadata (`Thumbs.db`, `ehthumbs.db`, `[Dd]esktop.ini`, `.idea/`, `.vscode/`, `*.swp`, `*.swo`, `*~`, `scratch/`).

#### Git Index Hygiene
- **Untracked Cached Backup & Build Files**:
  - Removed `backups/backup-2026-06-12T16-36-05-186Z.sql.gz`, `extension/dist.crx`, and `mobile/android/app/release.keystore` from Git cache index without touching local disk files.

## Current Session: VaultR 2026 Tablet Command Canvas, Responsive Dock & Folder Parity (2026-08-18)

### ✅ What Was Done

#### Universal Versioning & Build Metadata Architecture
- **`packages/core/src/version.ts` & `packages/core/src/index.ts`**:
  - Created universal single source of truth for versioning (`v0.2.7`), edition (`VaultR 2026`), build number (`2026.08.18`), build channel (`stable`), and cryptographic specification metadata.
  - Added build signature formatting helpers (`getAppVersionString`, `getBuildSignature`) and diagnostic payload types.
- **Synchronized Version Numbers across Manifests**:
  - Synchronously bumped root `package.json` (`0.2.7`), `packages/core/package.json` (`0.2.7`), `mobile/package.json` (`0.2.7`), `mobile/app.json` (version `0.2.7`, `versionCode: 7`), `extension/package.json` (`0.2.7`), and `extension/manifest.json` (`0.2.7`).
- **Interactive Release Notes & Changelog**:
  - Added `v0.2.7` release entry to `src/app/changelog/page.tsx` capturing tablet dock navigation, landscape dual-pane command dashboard, empty folder sync, and folder modification bug fix.

#### Mobile UI & Folder Navigation Refinements
- **`mobile/src/screens/VaultListScreen.tsx`, `mobile/src/screens/ItemFormScreen.tsx` & `mobile/src/store/vaultStore.ts`**:
  - Fixed bug where items could not be moved out of folders or changed to "No folder" (empty string evaluated to `undefined`, omitting the `folder` patch). Now sends `folder: null` to accurately clear or change folder association in both local cache and Postgres DB.
  - Enabled empty custom folder fetching and synchronization from `/api/vault/folders` upon vault unlocking (`unlock`), initial session restore (`initSession`), and background refresh (`fetchItems`).
  - Restored `"No folder"` (uncategorized entries) in the FOLDERS list with accurate live item counts and dedicated navigation filter.
  - Synchronized folder counter metrics (`FOLDERS (X)`) across both phone and tablet portrait/landscape dashboard stats cards.

#### Android Native Autofill Bottom Sheet & Suggestion Engine Overhaul
- **`AutofillSearchActivity.kt` & `activity_autofill_search.xml`**:
  - Rebuilt quick search as a smooth Android Bottom Sheet with rounded top corners, top drag pill handle, header, search bar, and empty state container.
  - Implemented strict context-filtered suggestions: when launched on a website or native app, displays **ONLY** matching credentials with an amber counter badge (`📍 Suggested for domain.com (X)`). If no credentials match, displays a clean empty state prompt rather than dumping the full vault.
  - Full vault search is instantly activated whenever the user enters a search query.
- **Keyboard Window Insets & Autofill Authentication Fixes**:
  - Removed `FLAG_ACTIVITY_NEW_TASK` from `PendingIntent`s in `VaultrAutofillService.kt` to allow `setResult(Activity.RESULT_OK, replyIntent)` to return the authenticated `Dataset` back to the calling app/browser.
  - Enabled `FLAG_MUTABLE` on Android 12+ so the Android OS Autofill framework can attach `AutofillManager.EXTRA_ASSIST_STRUCTURE`.
  - Added `StructureParser` fallback in `AutofillSearchActivity.kt` to ensure `usernameId`, `passwordId`, and `currentFocusedId` are always resolved.
  - Handled keyboard WindowInsets via `ViewCompat.setOnApplyWindowInsetsListener` to dynamically lift the bottom sheet above the software keyboard (`imeInsets.bottom`) and capped list max height so the search bar and results are fully visible while typing.

#### Web App Information Pages & Documentation Hub
- **`src/app/about/page.tsx`**:
  - Built comprehensive public **About VaultR 2026** page with hero illustration (`visionary-technology_f6b3.svg`), ambient glow, foundational architectural pillars, cross-platform client ecosystem matrix, and cryptographic specifications.
- **`src/app/changelog/page.tsx`**:
  - Built visual **Release Notes & Changelog** timeline with categorized badges (`Feature`, `Security`, `Performance`, `Mobile`, `Extension`, `Fix`), interactive platform filters, and complete milestone histories spanning all releases (`v0.2.4`, `v0.2.3`, `v0.2.2`, `v0.2.1`, `v0.2.0`, `v0.1.5`, `v0.1.0`).
- **`src/app/docs/page.tsx`**:
  - Built interactive **Documentation & User Guide Hub** with quick search, categorized topic guides (Quickstart, Crypto Spec, Self-Hosting Docker, Client Pairing, Import/Export), one-click code copy blocks, and responsive navigation.
- **`src/app/settings/about/page.tsx` & `src/app/settings/layout.tsx`**:
  - Added new **About & System** tab to Settings layout with live client telemetry (Browser/OS, WebCrypto SubtleCrypto availability check, storage quota estimate, active theme mode) and one-click "Copy Diagnostic Bundle" action.
- **Unified Branding & Header/Footer Navigation**:
  - Updated `src/app/privacy/page.tsx`, `src/app/terms/page.tsx`, and `src/app/security/page.tsx` with unified VaultR 2026 headers, badges, and cross-linking to `/docs` and `/changelog`.
  - Updated `src/app/page.tsx` hero badge to `"VaultR 2026 Edition · Zero-Knowledge · AES-256-GCM"` and enriched footer navigation and copyright.
  - Added subtle `VaultR 2026 v0.2.4` branding badges in `src/components/layout/Sidebar.tsx` and `src/components/layout/TopBar.tsx`.

#### Browser Extension Polish & Deep Linking
- **`extension/src/popup/SettingsScreen.tsx`**:
  - Integrated `VaultR 2026 v0.2.4 (Build 2026.08.16)` branding badge and AES-256-GCM verification pill.
  - Added **"VAULTR 2026 RESOURCES"** list linking directly to web documentation (`/docs`), changelog (`/changelog`), security architecture (`/security`), privacy policy (`/privacy`), and support (`/settings/support`).

#### Mobile App Polish & Deep Linking
- **`mobile/src/screens/SettingsScreen.tsx` & `mobile/src/lucide.d.ts`**:
  - Redesigned top user profile into an unboxed, prominent native header with larger 64px avatar, 20px bold typography, and removed card background border/link navigation.
  - Added **"VAULTR 2026 RESOURCES"** section launching in-app web browser sheets (`expo-web-browser`) for Docs, Changelog, Security Whitepaper, Privacy, and Help Desk.
  - Added **"SYSTEM & ABOUT"** section with tap-to-copy diagnostic signature and upgraded footer watermark.
- **`mobile/src/screens/VaultListScreen.tsx`, `VaultFilteredScreen.tsx` & `AuthenticatorScreen.tsx`**:
  - Unified FAB design across vault screens into standard circular buttons (`54×54`, `borderRadius: 27`, `bottom: 20`, `right: 20`).
  - Added matching circular Floating Action Button to the 2FA **Authenticator** page with `<Scan />` icon to immediately trigger camera QR code scanning.
  - Optimized the 2FA **Assign Modal**: changed "Create New Login Item" icon to `+`, added high-resolution `SiteIcon` favicons, decrypted and cached username/email sublabels, and replaced unvirtualized raw mappings with an optimized, lag-free `FlatList`.
- **`mobile/src/screens/ItemFormScreen.tsx`, `QrScannerModal.tsx` & `AuthenticatorScreen.tsx`**:
  - Replaced the key icon with the `<Scan />` icon on the 2FA QR code scanner trigger button in the add/edit item form, camera scanner header, and modal options.
- **`mobile/src/components/QrScannerModal.tsx`**:
  - Fixed 2FA camera QR scanner cutout overlay: converted multiple fragmented flexbox shade rows to a single continuous SVG mask with rounded `rx={16}` `ry={16}` cutout, eliminating horizontal subpixel light gaps and unshaded corner pixels.
- **`mobile/src/screens/UnlockScreen.tsx` & `src/components/vault/MasterPasswordPrompt.tsx`**:
  - Polished the Master Password unlock screen security logo and container div to dark aesthetic standards (`94×94px`, `rounded-2xl`, `#0d0d0d` background, `#27272a` border, `80px` lock logo, and smooth pulse halo with consistent background).
  - Maintained the centered flagship in-display fingerprint sensor with ambient breathing animation aligned with Samsung Galaxy ultrasonic sensor placement.
  - Implemented responsive keyboard adjustments to eliminate the Android bottom black strip gap and preserve immediate 1-tap visibility for the unlock button and helper links without scrolling.
- **Android Adaptive App Icons & Asset Standards**:
  - Rescaled Android adaptive icon (`adaptive-icon.png` & `ic_launcher_foreground.webp`) to official 66dp safe-zone standards (`0.44` scale), preventing clipping across circular, squircle, and rounded-square launchers.
  - Separated tight in-app UI lock assets from launcher icons and regenerated all Android mipmap densities (`mdpi` to `xxxhdpi`).
- **Android Security & Manifest Hardening**:
  - Removed risky unused permissions (`RECORD_AUDIO`, `SYSTEM_ALERT_WINDOW`, legacy storage) and sanitized `accessibility_service_config.xml` (`flagDefault|flagIncludeNotImportantViews`) to prevent Play Protect heuristic false-positives and avoid triggering banking anti-fraud security guards.
  - Set default auto-lock background timeout to **5 minutes** in `mobile/src/services/autoLock.ts`.
- **`mobile/src/screens/settings/AutofillSettingsScreen.tsx`**:
  - Redesigned with dark aesthetic tokens, native Android autofill status indicators, quick settings tile guide, and a dedicated warning callout on the legacy accessibility fallback explaining banking/security app conflicts and recommending it be kept OFF.
- **Android Google OAuth Flow & Deep Link Resolution**:
  - Configured `vaultr://` scheme `intent-filter` on `MainActivity` in `mobile/android/app/src/main/AndroidManifest.xml`.
  - Added `WebBrowser.maybeCompleteAuthSession()` and `Linking` deep link listeners in `mobile/src/App.tsx` and `mobile/src/store/vaultStore.ts` to capture tokens across browser dismissals and app switches.
  - Enhanced server `/api/auth/mobile-callback` with PostgreSQL session/cookie fallback and auto-redirect support.
  - Resolved `state_mismatch` error by creating `/api/auth/mobile-start` endpoint and launching Custom Tabs directly from the server to guarantee state cookies are preserved in the browser context across proxies, localhost, and production.
- **Mobile Account Settings Redesign & Avatar Visibility**:
  - Segregated Storage Usage and Personal Details into dedicated, standalone cards. Added an explicit `Optional` badge pill to the Personal Details section.
  - Enhanced `/api/auth/mobile-callback` and `handleAuthRedirectUrl` to propagate `image` and `avatarUrl` from OAuth and DB profiles, and added image load error fallback recovery across mobile screens.
- **Accurate Storage Usage Engine (Server, Web & Mobile)**:
  - Updated `/api/vault/profile`, `/api/me`, and `/api/auth/me` to compute live real-time storage used by aggregating all non-deleted vault attachments (`vault_attachments.size_bytes`) and encrypted item payloads (`vault_items.encrypted_blob`), auto-updating cached profile storage values.
  - Replaced hardcoded storage value in mobile `AccountSettingsScreen.tsx` with dynamic server profile loading and local loaded item size fallback calculation.
- **Account Dropdown Menu Polish**:
  - Renamed "Profile" to "Settings" with a Lucide `Settings` gear icon in `src/components/layout/TopBar.tsx`.
- **2FA Favicon & Countdown Ring Sizing**:
  - Scaled up 2FA site favicons to fit snugly and boldly inside circular countdown sync rings across mobile (`TotpCode.tsx`, `SiteIcon.tsx`) and web (`src/app/vault/authenticator/page.tsx`). Added `borderless` support to prevent inner double-border clipping.

- **Mobile Native Autofill & Biometric Unlock Bridge**:
  - Upgraded `VaultrAutofillService.kt` to present both dropdown menu items and **inline keyboard suggestion chips** (Gboard, Samsung Keyboard) across all API levels (API 26 to API 35).
  - Implemented locked vault detection: displays "🔒 Vault is locked" with tap-to-unlock on both dropdown and keyboard strip, automatically routing into `AutofillSearchActivity` and launching biometric authentication in `MainActivity`.
  - Implemented unlocked vault detection: directly presents matched credentials with 1-tap fill and always appends a "VaultR" search option at the end.
  - Upgraded `AutofillSearchActivity.kt` to handle native Android autofill authentication intents (`EXTRA_IS_AUTOFILL_REQUEST`) and construct/return native `Dataset`s (`EXTRA_AUTHENTICATION_RESULT`) directly to the OS framework, bypassing accessibility service requirements for direct injection.
  - Implemented `VaultrAutofillModule.kt` broadcast triggers (`com.vaultr.mobile.AUTOFILL_UNLOCKED`) and `finishAutofillUnlock()` lifecycle bridge in `UnlockScreen.tsx` to automatically minimize the app and return to the search sheet upon successful biometric/master password decryption.

- **Universal Card Expiry & Network Auto-Detection Parity**:
  - Enhanced `importer.ts` (`normalizeExpiry`, `normalizeExpiryParts`, `parseBitwardenJson`, `mapCsvRow`) to handle split Bitwarden fields (`expMonth: "8"`, `expYear: "2029"`, `expirationMonth`, `expirationYear`, `month`, `year`) and ISO/slash variants (`YYYY-MM`, `MM/YY`, `MM/YYYY`).
  - Added `extractExpiryParts` in `NewEntryDialog.tsx` and full state re-synchronization on `initialData` changes when opening Edit mode on the web.
  - Added onBlur validity checks (`01–12` month check, `YY/YYYY` year check with red highlight error hints) to `ItemFormScreen.tsx` on Mobile matching the website UX.
  - Standardized card persistence on both web and mobile to save both combined `expiry` ("MM / YYYY") and normalized individual `expMonth` ("MM") and `expYear` ("YYYY") fields.
  - Implemented `detectCardBrand` utility and dynamic network resolution across web card visual previews and details view to eliminate "Auto-detect" reset bugs.

## Current Session: VaultR 2026 Dashboard Generator Integration, Mobile UI/Icon Scaling & UI Parity (2026-08-17)

### ✅ What Was Done

#### Web Vault Generator Dashboard Integration & Color Highlighting
- **Integrated `/vault/generator` Route**:
  - Replaced isolated standalone generator page with an in-dashboard experience preserving active sidebar, top bar, cryptographic master session, and search command palette.
  - Linked Wand icons in `TopBar.tsx`, `Sidebar.tsx`, `BottomNav.tsx`, and `CommandPalette.tsx` directly to `/vault/generator`.
  - Added 1-click **"Save to Vault as New Item"** action that pre-fills `NewEntryDialog` and persists encrypted entries in zero-knowledge.
  - Updated session history items with a 1-click **"Use in Vault"** action.
- **Continuous Syntax-Highlighted Character Output**:
  - Refactored character color-coding from isolated boxed divs to a continuous, sleek monospace string with differentiated syntax colors (lowercase: light neutral, uppercase: cyan blue, digits: amber gold, symbols: rose coral).

#### Universal Versioning & Landing Page Polish
- **Dynamic Version Binding**: Bound all `/about`, `/docs`, `/changelog`, TopBar, and Sidebar version tags to `VAULTR_VERSION` (`0.2.6`).
- **Landing Page Polish**: Updated step connector line to a sleek continuous 1px rule, smoothed FAQ accordion transitions, and updated illustration to `question-answered_ezyn.svg`.

#### Mobile Icon & Logo Scaling Parity
- **In-App Logos & Header Branding**:
  - Scaled header brand logos across `VaultListScreen` (`138×32px`), `SettingsScreen` (`98×26px`), `AuthScreen` (`115×24px`), and `UnlockScreen` (`105×22px`).
- **Item Icons & Favicons**:
  - Scaled baseline `SiteIcon` and list item badge boxes to `38×38px` with `22px` iconography and `90%` image fill.
- **Android Adaptive Launcher Assets**:
  - Scaled adaptive icon foreground glyph in `adaptive-icon.png` and `ic_launcher_foreground.webp` (from 31.6% to 48.7% canvas fill) to match official Android circular/squircle mask proportions.

#### Web Vault UI Polish & Default Folders State
- **Minimal Credential Fields**: Restructured `NewEntryDialog.tsx` login fields to be clean and minimal directly on the modal surface, eliminating nested container boxes and aligning the `Generate ⌘G` trigger.
- **Default Closed Folders in All Items View**: Configured `/vault` (All Items view) to keep all custom folders (including nested folders) closed/collapsed by default, while keeping the **Uncategorized** group open and visible by default.
- **Compact & Colorized Inline Password Generator**: Redesigned dialog inline password generator widget to be slim, sleek, and compact (removed Passphrase tabs, added character syntax coloring, streamlined inline copy/regen/use actions, and added compact length slider with character set toggles).
- **High-Contrast Slider Track & Label Styling**: Upgraded length slider with a crisp white progressive fill track, white handle thumb, and bright `text-neutral-100` label for clear visibility against dark backgrounds.
- **Spotlight Search Live Preview & Edit Integration**: Fixed card visual preview in `CommandPalette.tsx` by passing raw decrypted numbers to prevent premature digit masking from breaking brand auto-detection (Visa, Mastercard, AMEX, RuPay, Discover), added 1-click **Edit** (`<Edit2 />`) and **Open** actions to the live preview header and hover search rows, supported `/vault?edit=ID` param to open the edit dialog directly, and added quick copy pills (Username, Password, Card Number, CVV, Note).
- **Synchronized Search Result Indexing**: Fixed index-ordering desync in `CommandPalette.tsx` by structuring `allResults` to match the exact template group sequence (`Logins -> Cards -> Notes -> Addresses -> Profiles -> Quick Actions`), eliminating selection and live preview inversion between different item types.
- **Smooth Scroll & Auto-Expansion on Search Open**: Enhanced `/vault` router handler to automatically expand any collapsed parent/ancestor folders when opening an item from search, smoothly scroll the viewport to center the target element, and apply a subtle focus ring highlight.

#### Tablet & Landscape Adaptive Layout for Mobile Client
- **Universal Responsive Hook (`mobile/src/utils/responsive.ts`)**:
  - Implemented `useResponsive()` with breakpoint thresholds (`BREAKPOINTS`), real-time orientation detection (`isLandscape`), tablet detection (`isTablet`), and 2-column split layout activation (`isSplitView`).
- **Standardized Card Preview Aspect Ratio (`mobile/src/components/ItemPreviewCard.tsx`)**:
  - Wrapped visual preview in a container with `maxWidth: 380, width: "100%", alignSelf: "center"`, preserving the standardized `1.586` card aspect ratio across all screen sizes and preventing distortion on tablets.
- **2-Column Split View in Item Detail (`mobile/src/screens/ItemDetailScreen.tsx`)**:
  - In landscape/tablet mode, displays a balanced 2-column view: Left column houses the fixed `ItemPreviewCard`, template badge card, and website launch action; Right column houses scrollable credentials, 2FA TOTP code, custom fields, and security audit metadata.
- **2-Column Split View in Item Form (`mobile/src/screens/ItemFormScreen.tsx`)**:
  - In landscape/tablet mode, displays the live preview canvas and entry type pills in the left column, with form input fields and attachment dropzone in the scrollable right column.
- **2-Column Split View in Password Generator (`mobile/src/screens/GeneratorScreen.tsx`)**:
  - In landscape/tablet mode, displays mode tabs, colorized output card, strength meter, and copy/regenerate actions on the left, with length slider, character toggles, presets, and generation history on the right.
- **Adaptive Multi-Column TOTP Grid (`mobile/src/screens/AuthenticatorScreen.tsx`)**:
  - Automatically arranges 2FA verification code cards into a clean 2-column grid on tablets and landscape orientations.
- **Adaptive Vault Dashboard Layouts for Tablets & Phones (`mobile/src/screens/VaultListScreen.tsx`)**:
  - **Portrait Mode (Phone & Tablet)**: Formatted into a clean, centered single-column layout (max-width 580px on tablets) with natural mobile hierarchy: Favourites, Category Types, Collapsible Folder Tree, and Trash.
  - **Landscape Mode (Tablets & Wide Screens)**: Redesigned into a purpose-built dual-pane Command Dashboard with Category Types, Folder Tree, and Trash on the left, and a Vault Status/Quick Action Hub, 2-column Favourites Card Grid, and Recent Activity list on the right.
- **Minimal Compact Tablet Left Navigation Rail (`mobile/src/navigation/MainTabs.tsx`)**:
  - Refined tablet rail into a sleek, 72px compact dock: vertically centered navigation tab stack, removed top brand clutter, polished active dark card indicators with subtle elevation, muted inactive items, and integrated a dedicated bottom red-tinted lock button (`#f87171` / `rgba(239, 68, 68, 0.08)`).
- **Tablet Master Password Screen Keyboard Stability (`mobile/src/screens/UnlockScreen.tsx`)**:
  - Prevented the Master Password unlock card, lock logo, and typography from abruptly jumping up or shrinking when opening floating/split keyboards on tablets (`isTablet`), keeping the unlock card smoothly centered and fixed in place.
- **Resolved TSX Syntax & Component Returns Across Mobile Screens (`ItemDetailScreen.tsx`, `GeneratorScreen.tsx`, `VaultListScreen.tsx`)**:
  - Cleaned up duplicated return hierarchies and store handler references, achieving clean compilation with 0 errors across all mobile packages.

---

### 📌 What's Next
- Re-verify cross-platform file attachment roundtrips (upload on Mobile -> download on Web, upload on Web -> download on Mobile).
- Test native autofill behavior across different browser apps (Chrome, Firefox, Brave) and native login screens.
- Polish mobile autofill sheet UI and empty state illustrations.




