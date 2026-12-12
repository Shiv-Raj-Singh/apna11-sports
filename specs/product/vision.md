---
spec: SPEC-VISION
title: Product Vision
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# Product Vision

**Apna11 Sports — Apna Maidan, Apni Pehchaan.**

Give every village cricket tournament the structure, record-keeping and
visibility that today only professional leagues enjoy. A player from a
small town should be able to point at a permanent, public cricket profile
— real matches, real scores, real statistics — and say: that is me.

## What we are building

A tournament management platform for grassroots cricket in India:

- Organizers create and run tournaments without spreadsheets and paper.
- Scorers record ball-by-ball on a phone at the ground, even on flaky
  networks, and the data is never lost.
- Players build permanent profiles and career statistics that persist
  across tournaments and seasons.
- Anyone — family, friends, the village — can follow live scores,
  points tables and leaderboards with **no account and no app install**.

## Principles

1. **Mobile-first, low-bandwidth first.** The primary device is an
   affordable Android phone on unstable 3G/4G. Every design choice is
   tested against that constraint.
2. **Simple enough for non-technical users.** A scorer mid-match cannot
   fight the UI. Rural, first-time smartphone users are a core audience.
3. **Public by default, private where it matters.** Scores, fixtures and
   stats are open to all; personal information is protected.
4. **Scoring data is sacred.** A confirmed delivery is durable and
   auditable. We would rather lose a feature than a ball.
5. **Small, honest system.** One deployable unit, boring technology,
   affordable to run at village scale. No infrastructure the product
   does not yet need.
6. **Multilingual by design.** English first, Hindi next; UI text is
   externalized from day one.

## What this is not (yet)

Not a betting, streaming or payments platform. Not a multi-sport platform.
Not native apps. These are documented as future direction in
[../domains/future-modules.md](../domains/future-modules.md).
