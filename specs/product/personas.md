---
spec: SPEC-PERSONAS
title: User Personas
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# User Personas

Product personas (who uses it) — distinct from the engineering personas
(Arjun/Kavya/Vikram) who build it.

## Raman — Tournament Organizer

- 42, runs the village annual tournament; committee volunteer, not a
  software person. Mid-range Android, WhatsApp-heavy.
- Needs: create tournament, approve players/teams, publish fixtures,
  announce changes, resolve disputes with records to back him.
- Pain today: paper draws, phone calls, disputed results.
- Design implication: guided flows, defaults everywhere, no jargon.

## Bhola — Scorer

- 24, plays himself when not scoring. One phone, patchy network at the
  ground, scores alone for a whole match.
- Needs: big tap targets, minimal steps per ball, visible confirmation
  that each ball was saved, undo for mistakes.
- Pain today: paper book + somebody shouting score updates.
- Design implication: scoring screen is the highest-stakes UI in the
  product; must show pending vs confirmed state clearly.

## Chintu — Player

- 19, all-rounder, first smartphone, limited English.
- Needs: register with his phone number, upload a photo, see his matches
  and career runs.
- Design implication: OTP over passwords; simple language; profile he can
  share.

## Dadi ji — Public Viewer

- Any age, anywhere — family in the city following the village match.
- Needs: open a shared link, see the live score, ball-by-ball, points
  table. **No account, no app, no friction.**
- Design implication: public pages must work on the cheapest phone and
  slowest connection; shareable links are a core feature.

## Shambhu — Team Owner / Captain

- 30, puts a team together, pays entry, picks the XI.
- Needs: build squad, register team, set playing XI before deadline.
- Design implication: team-scoped permissions; can't touch scoring.

## Edge considerations

- Low-literacy users → icons + minimal text, verification-friendly flows.
- Shared phones → OTP login is the norm; session must be easy to end.
- A person often holds several roles (organizer plays too) — multiple
  roles per user is a first-class requirement (AUTH-008).
