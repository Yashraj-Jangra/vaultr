# Contributing to VaultR

Thank you for helping improve VaultR! Because VaultR operates as a synchronized zero-knowledge ecosystem across **Web**, **Shared Core**, **Browser Extension**, and **Mobile (Android)**, every change must keep wire formats, encryption invariants, and UX behavior aligned across platforms.

---

## Repository Structure

| Workspace | Path | Description |
| :--- | :--- | :--- |
| **Web & API** | `src/` | Next.js App Router frontend, Better Auth, Drizzle ORM Postgres API, MinIO S3 storage |
| **Shared Core** | `packages/core/` | Shared `@vaultr/core` AES-256-GCM crypto, TOTP, password generator, importer/exporter, domain matching, API client |
| **Extension** | `extension/` | Chromium Manifest V3 popup, background service worker, autofill & WebAuthn bridge |
| **Mobile & Android** | `mobile/` | Expo React Native app + native Kotlin Autofill, Credential Manager passkeys, Accessibility fallback |

---

## Local Development Setup

### Prerequisites
- Node.js 20+ and npm
- Docker & Docker Compose (for PostgreSQL + MinIO S3 attachment/avatar storage)
- Android Studio / JDK 17+ (only if building native Android code in `mobile/android/`)

### 1. Install Dependencies & Configure Environment
```bash
npm install
cp .env.example .env.local
```
Update `BETTER_AUTH_SECRET`, Postgres credentials, and MinIO settings in `.env.local`. Never commit `.env`, `.env.local`, `*.pem`, or test credential files.

### 2. Start Infrastructure & Run Migrations
```bash
docker compose up -d postgres minio
npm run db:push:dev
```

### 3. Run Workspaces
- **Web App (`http://localhost:3000`):** `npm run dev`
- **Core Package (`@vaultr/core`):** `npm run build --prefix packages/core`
- **Browser Extension (`extension/dist/`):** `npm run dev --prefix extension` (or `npm run build --prefix extension` for production Webpack output)
- **Mobile App (Expo):** `npm run android` (or `npm run start --workspace=mobile`)

---

## Branch, Issue & Pull Request Workflow

1. **Always check open issues first:** See [GitHub Issues](https://github.com/Yashraj-Jangra/vaultr/issues) before starting work.
2. **Branch from `dev`:** Create focused branches (`feat/<topic>`, `fix/<topic>`, `sec/<topic>`, `docs/<topic>`, `chore/<topic>`). Do **not** open feature PRs directly against `main`; only maintainers merge release/sync PRs from `dev -> main`.
3. **Link your issue:** Every PR should reference its tracking issue in the PR description (`Closes #<num>` or `Refs #<num>`).
4. **Keep commit messages concise & emoji-prefixed:** Follow the emoji commit convention in [`AGENTS.md`](AGENTS.md) (e.g., `🐛 fix empty trash stale closure in VaultContext`), without ticket tags in commit titles.
5. **Verify Zero-Knowledge & Cross-Platform Parity:**
   - Never transmit plaintext vault payloads, master passwords, or unencrypted secrets to server routes or logs.
   - Verify whether changes to `VaultItem`, `unencryptedPayload`, or API routes also require updates in `extension/` or `mobile/`.

### Pre-PR Checklist
Run before pushing:
```bash
npm run build --prefix packages/core
npx tsc --noEmit
npx --prefix mobile tsc --noEmit
npm run build --prefix extension
```

---

## Automated Review & Maintenance Bots
- **CodeRabbit** performs automated line-by-line PR & security reviews configured via `.coderabbit.yaml`.
- **Hydra Maintainer (`hydra-maintainer`)** checks PR health signals, size labels, linked issues, and contributor onboarding via `.github/hiero-bot.yml`.

If you discover a **security vulnerability**, do **not** open a public issue or PR — follow [`SECURITY.md`](SECURITY.md) instead.
