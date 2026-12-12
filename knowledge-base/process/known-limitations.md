---
article: KB-PROC-LIMITS
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
related-specs: [SPEC-OFFLINE, SPEC-DEPLOY]
---

# Known Limitations (current, honest)

- **Offline scoring is tolerance, not offline-first.** Unconfirmed
  deliveries queue; a delivery still being typed during a network drop
  needs re-entry. Full offline = Phase 2.
- **One scorer per match.** No concurrent scoring, no merge.
- **Single-instance deployment assumption.** Socket.IO without Redis
  adapter means sticky, single-process fan-out.
- **No SMS provider chosen.** OTP is provider-pluggable; local dev uses
  a fixed code. Real delivery needs a costed decision (OQ-OPS-02).
- **English only.** i18n-ready, Hindi untranslated.
- **Stats MVP is basic.** Rankings/POTM formulas deferred.
- **No DR drill run yet.** Backups are designed, not yet exercised.
- **Automation is design-stage.** Persona triggering is manual; the
  GitHub Actions/Devin-API sync is specified, not operational
  (`workflows/spec-sync.md`).
