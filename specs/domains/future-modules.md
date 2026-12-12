---
spec: SPEC-FUTURE
title: Future Modules
version: 0.1.0
status: Proposed
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# Future Modules

Intentionally separated from the MVP. Each needs its own spec document
and requirement ID range when activated — this file is a parking lot,
not a spec.

| Module | Notes | Trigger to specify |
|---|---|---|
| Payments & gateway integration | Real collection behind FEE-005 provider interface; fees catalog already exists (see fees-pricing.md); also donations, sponsorship, expenses, prizes | First tournament wanting real paid entry |
| Push notifications | Score alerts, results, announcements | Phase 2 |
| WhatsApp integration | Announcements + score push where the audience already lives | Phase 2/3 |
| YouTube live streaming | Match page embeds | Phase 3+ |
| Photo gallery & highlights | Match/tournament media | Phase 3 |
| Hindi UI | i18n already architectural requirement (NFR-008); translation assets needed | Phase 2 |
| Native apps | React Native + Expo; PWA covers MVP | If PWA adoption limits emerge |
| Additional sports | Rules-engine pattern generalizes; new domain spec per sport | Post-cricket traction |
| Auction | Draft spec exists: [auction.md](auction.md) | Organizer demand |
| Multi-scorer concurrency | Documented in [offline-sync](../cross-cutting/offline-sync.md) | Field demand |

Rules for this parking lot:

- An item here can never be implemented — activate it by writing a real
  spec with requirement IDs first.
- Keep it short; elaborate only when activating.
