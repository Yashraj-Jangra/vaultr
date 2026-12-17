# Security Policy

VaultR is a zero-knowledge password and secrets manager. Because encryption, authentication, browser autofill, and native credential storage cross multiple runtimes (`packages/core`, Next.js web/API, Chrome extension, React Native mobile, and Android native services), **we take security reports seriously**.

---

## Reporting a Vulnerability (Do Not Open Public Issues)

**Please do NOT report security vulnerabilities, authentication bypasses, XSS/CSRF/SSRF vectors, or cryptographic weaknesses via public GitHub issues or pull requests.**

Instead, please report them privately:
1. Open a private security advisory on GitHub:
   https://github.com/Yashraj-Jangra/vaultr/security/advisories/new
2. Include as much detail as possible:
   - Affected subsystem (`src/`, `packages/core/`, `extension/`, `mobile/`, or `mobile/android/`)
   - Version/commit hash (`VAULTR_VERSION` in `packages/core/src/version.ts`)
   - Step-by-step reproduction instructions or minimal proof of concept
   - Security impact assessment under VaultR's zero-knowledge threat model

### Response Timeline
- **Acknowledgement:** Within **72 hours**
- **Triage & Assessment:** Within **7 days**
- **Coordinated Fix & Advisory:** Once a patch is verified on `dev` and released on `main`, a GitHub Security Advisory will be published crediting the reporter (unless anonymity is requested).

---

## Supported Versions

Security fixes target the latest minor release on `main` (`0.2.x`) and active development on `dev`. Self-hosters should track the latest SemVer release tag and Docker image.

---

## Out of Scope
- Attacks requiring an already unlocked device with full root/system privileges or physical extraction of an unlocked session
- Rate-limiting or brute-force tests run against public demo instances without prior permission
- Findings solely in third-party upstream browser or OS password-manager UIs outside VaultR's control
