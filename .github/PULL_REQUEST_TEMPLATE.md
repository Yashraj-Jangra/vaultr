## Summary
<!-- Briefly describe what this PR changes and why. -->

## Linked Issue(s)
<!-- Required by Hydra Maintainer quality gates (`Closes #<num>` or `Refs #<num>`). -->
Closes #

---

## Subsystems Affected
- [ ] Web (`src/`)
- [ ] Shared Core (`packages/core/`)
- [ ] Browser Extension (`extension/`)
- [ ] Mobile App (`mobile/`)
- [ ] Android Native (`mobile/android/`)
- [ ] Database / API / Infra

---

## Cross-Platform Parity & Security Checklist
- [ ] Zero-knowledge invariant preserved (no plaintext passwords, keys, or secrets transmitted or logged)
- [ ] Wire format & payload compatibility verified across Web, Extension, and Mobile (`unencryptedPayload`, `encryptedBlob`, attachments)
- [ ] Version / docs / `.env.example` updated if environment variables or schemas changed

## Verification Checks Run
- [ ] `npm run build --prefix packages/core`
- [ ] `npx tsc --noEmit`
- [ ] `npx --prefix mobile tsc --noEmit`
- [ ] `npm run build --prefix extension`
- [ ] `npx eslint <changed-files>`
