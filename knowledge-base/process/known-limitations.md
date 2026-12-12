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
- **No SMS provider chosen.** No ₹0 SMS OTP exists — proposed launch =
  assisted OTP via organizer (AUTH-001, OQ-OPS-02); local dev uses a
  fixed code.
- **₹0 stack sleeps.** Render API spins down after 15 min idle (~1 min
  cold start); Neon DB scales to zero after 5 min. Match-day warm-up
  mitigates; see `specs/operations/match-day-readiness.md`.
- **Free-tier ceilings:** Render 750 instance-hrs/mo + 5 GB egress;
  Neon 1 GB storage + 100 CU-hrs; Vercel Hobby = non-commercial ToS.
- **No persistent disk on free API host** — photo storage needs external
  free object storage or deferral (OQ-OPS-03).
- **English only.** i18n-ready, Hindi untranslated.
- **Stats MVP is basic.** Rankings/POTM formulas deferred.
- **No DR drill run yet.** Backups are designed, not yet exercised.
- **Automation is design-stage.** Persona triggering is manual; the
  GitHub Actions/Devin-API sync is specified, not operational
  (`workflows/spec-sync.md`).

## DEF-001 — PWA install incomplete (open)

NFR-004 requires manifest + service worker + offline shell; Epic 0
shipped manifest only. Browsers will not offer "install" until a
service worker registers, and no offline shell exists. Routed to the
offline-sync / PWA hardening epic — must land before any offline or
installability claim is made to users. Owner: Arjun when epic scheduled.
