<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Vaultr UI & Modal Design Guidelines

Follow these core UI design and theming principles across the Vaultr application:

## 1. Minimal, Card-Free Dialogs
- **No Div Clutter**: Avoid wrapping confirmation options inside nested div boxes, borders on borders, radio buttons, or multi-step option cards.
- **Direct Layout**: Keep modal dialogs minimal, centered, and visually uncluttered.

## 2. Clear Action Hierarchy
- **Primary Action**: Prominent 1-tap button (`bg-neutral-100 text-neutral-900 font-semibold hover:bg-white`) for the primary/safe workflow (e.g., *"Delete Folder (Keep Items)"*).
- **Secondary Destructive Action**: Subtle red text link or ghost action at the bottom (e.g., *"Delete folder and move X items to Trash"* with a `Trash2` icon) to keep destructive alternatives accessible without crowding the main flow.
- **Dismissal**: Top-right `X` close icon + `Esc` key listener + backdrop click.

## 3. Hero Illustrations
- Anchor modals and empty states with relevant SVG illustrations from `/public/illustrations/` (e.g., `throw-away_k2t5.svg`, `new-entries_xw4m.svg`) centered with subtle ambient glow (`bg-amber-500/5 blur-xl`) instead of generic alert box icons.

## 4. Theme & Surface System
- **Backdrop**: `bg-black/80 backdrop-blur-md`
- **Surface**: `bg-neutral-950 border border-neutral-800/80 rounded-2xl p-6 shadow-2xl`
- **Text**: `text-neutral-100` headings, `text-neutral-400` body text, `text-neutral-200 font-semibold` highlights.

---

# Git Workflow & Commit Rules

1. **Commit Message Format**:
   - Every commit message must start with the most accurate, contextual emoji representing the change type, followed by a single space, and a concise, lowercase, direct description.
   - No robotic AI phrasing (avoid *"Refactored codebase to optimize performance metrics"*).
   - No sprint, ticket, or milestone tags in commit messages (keep purely technical).

### Curated Commit Emoji Guide

| Emoji | Category | Use When | Example |
| :--- | :--- | :--- | :--- |
| ✨ | **Feature** | Adding new features or user capabilities | `✨ add folder collapse toggle to sidebar` |
| 🚀 | **Milestone / Launch** | Major release, new page, or architecture upgrade | `🚀 launch vaultr 2026 information hub` |
| 🐛 | **Bug Fix** | Fixing bugs, crashes, or broken behavior | `🐛 fix crash when opening empty files` |
| 🩹 | **Hotfix** | Quick, minor patch or edge-case handling | `🩹 patch null check on avatar uri` |
| 🛡️ | **Security** | Security hardening, auth, vulnerability fixes | `🛡️ enforce pbkdf2 zero-knowledge key separation` |
| 🔑 | **Cryptography** | Crypto algorithms, WebCrypto, TOTP, key derivation | `🔑 add subtlecrypto aes-gcm binary encryption` |
| 📱 | **Mobile** | React Native, Expo, iOS, Android features/fixes | `📱 fix android 15 scoped storage file staging` |
| 🧩 | **Extension** | Browser extension, popup, autofill, content scripts | `🧩 add instant credential autofill on input focus` |
| 🎨 | **UI & Design** | Styling, colors, dark mode, animations, layouts | `🎨 polish dark mode contrast on settings dialog` |
| ⚡ | **Performance** | Speed improvements, caching, query optimization | `⚡ speed up client vault item decryption` |
| 🧹 | **Cleanup** | Removing dead code, unused assets, tidy up | `🧹 remove deprecated file system calls` |
| ♻️ | **Refactor** | Code restructuring without feature changes | `♻️ extract totp timer into reusable hook` |
| 🗄️ | **Database** | Drizzle ORM, PostgreSQL schema, migrations | `🗄️ add folders table with recursive parent relation` |
| 📦 | **Dependencies** | Package updates, version manifests, npm scripts | `📦 bump vaultr version to 0.2.4 across manifests` |
| 📝 | **Documentation** | Docs, guides, README, changelogs | `📝 document docker compose self-hosting guide` |
| 🔧 | **Config / Tooling** | Config files, webpack, tsconfig, env vars | `🔧 configure path alias for @vaultr/core` |
| 🧪 | **Testing** | Unit tests, mock fixtures, test suites | `🧪 add aes-gcm wire format roundtrip tests` |
| 🌐 | **Networking / API** | API routes, network resilience, endpoints | `🌐 add retry handler for token refresh` |

2. **Local Commits Only (No Auto-Sync)**:
   - Always commit locally to git on the system.
   - **NEVER run `git push` or sync to remote repositories until explicitly asked by the user.**

3. **History Cleanup & Timeline Adjustments**:
   - Whenever asked to clean the commit history:
     - Squash / merge messy or intermediate WIP commits into clean, logical, atomic commits with proper emoji prefixes.
     - Adjust author/committer dates (`GIT_AUTHOR_DATE` / `GIT_COMMITTER_DATE`) realistically across active development windows to maintain a realistic, smooth timeline if the project has not committed for several days.

4. **Versioning & Changelog Synchronization**:
   - Source of truth: `packages/core/src/version.ts` (`VAULTR_VERSION`, `VAULTR_EDITION`, `VAULTR_BUILD_NUMBER`, `VAULTR_BUILD_CHANNEL`).
   - Keep all manifests (`package.json`, `extension/manifest.json`, `extension/package.json`, `mobile/package.json`, `mobile/app.json`) in sync when bumping versions.
   - Maintain `src/app/changelog/page.tsx` with release notes and categorized tags (`✨ Feature`, `🛡️ Security`, `⚡ Performance`, `📱 Mobile`, `🧩 Extension`, `🔧 Fix`).

5. **Cross-Platform Parity & Impact Verification**:
   - VaultR functions as an ecosystem spanning Web (`src/`), Extension (`extension/`), Mobile (`mobile/`), Core (`packages/core/`), and Database.
   - Before modifying any data structures, payload fields, or UI workflows, verify full cross-system impact:
     - Check if Web or Extension rely on this exact format (e.g. `unencryptedPayload.note`, `unencryptedPayload.entryNotes`).
     - Ensure data contracts remain 100% interoperable across all clients without divergence.
     - Detail what else must change across other subsystems whenever a change is proposed.

6. **Branch & Pull Request (PR) Workflow**:
   - Always do active feature and bugfix work on the `dev` branch (or dedicated feature branches).
   - Never commit directly to `main` without explicit instructions.
   - Stage, test, and commit changes on `dev`. When ready to deploy or merge into `main`: push `dev`, open a Pull Request referencing the GitHub issue(s) (`Closes #<num>` / `Refs #<num>`), and merge to `main`.

---

# GitHub Issue Tracking & Synchronization (`Yashraj-Jangra/vaultr`)

Always keep active track of repository GitHub issues (including audit backlog `#25`–`#60` and all newly opened issues):

1. **Pre-Work Issue Check**:
   - Before fixing a bug, implementing a feature, or modifying shared behavior, inspect open GitHub issues (`gh issue list -R Yashraj-Jangra/vaultr --state open --limit 100`).
   - *Environment note (Windows)*: If `gh` on `PATH` resolves to legacy `node-gh`, invoke `"C:\Program Files\GitHub CLI\gh.exe"` directly.

2. **Post-Fix Related-Issue Action Rule**:
   - Whenever code is fixed, refactored, or added, **check for all related GitHub issues** matching the edited files, API routes, crypto flows, or subsystems (Web, Extension, Mobile, Android, Core, Admin).
   - Take appropriate, accurate action on every matched issue:
     - **Keep commit messages clean**: Follow Rule 1 above (no `[#25]` ticket tags inside commit messages); link issue numbers in PR descriptions and issue comments instead.
     - **Fixed on `dev` / feature branch (pending release to `main`)**: Post a concise comment on each affected issue noting what changed, the local commit/branch, and checks run (e.g., `npx tsc --noEmit`, build/test results), and add `Closes #<num>` to the `dev -> main` Pull Request body so GitHub auto-closes it on merge. (Only close directly on the spot when verified on `main` or explicitly requested by the user.)
     - **Partially fixed (e.g., 1 of 3 platforms updated)**: Comment clearly on which subsystem/checklist items remain open, check off completed items in the issue if applicable, and keep the issue **open**.
     - **Duplicate, invalid, or superseded**: Close with the appropriate label (`duplicate`, `invalid`, or `wontfix`) and link the canonical issue/commit explaining why.
   - **New discoveries**: Whenever new bugs, security gaps, or tech debt are discovered outside the current task scope, log an atomic GitHub issue using `[Scope] Concise clear title` and existing repo labels (`bug`, `enhancement`, `documentation`).

---

# Open-Source Maintenance & Governance Rules

1. **Release, Tag & Changelog Hygiene**:
   - Tag verified `main` merges with matching SemVer tags (`vX.Y.Z` aligned with `packages/core/src/version.ts` and `src/app/changelog/page.tsx`) so mobile/extension update checkers resolve accurately.
2. **Pre-PR Verification Gate**:
   - Verify TypeScript across all workspaces (`npx tsc --noEmit`, `npx --prefix mobile tsc --noEmit`, `npx --prefix packages/core tsc --noEmit`), extension production build (`npm run build --prefix extension`), ESLint checks (`npm run lint` cleanly on touched files until pre-existing errors in `#61` are resolved), and tests before pushing or opening PRs to `main`.
3. **Zero-Knowledge & Contributor Safety**:
   - Never expose unpatched security exploit PoCs in public issues/commits before fixes ship; handle sensitive vulnerability disclosures privately once `SECURITY.md` / Private Vulnerability Reporting is enabled.
   - Never stage or commit local secrets (`.env*`, `*.pem`, `test_credentials.md`, `test_users.md`) or temporary diagnostic/scratch scripts.
   - Keep contributor docs (`README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `LICENSE`) synchronized whenever architecture, env vars, or dependencies change.
