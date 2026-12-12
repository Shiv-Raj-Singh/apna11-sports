# ADR-0003 — Next.js PWA + Tailwind (no native apps in MVP)

- **Status:** Proposed (D-007) | **Date:** 2026-12-12

## Context

Audience won't install an app store binary for a village tournament; the
scorer and viewers are on cheap Android browsers. Product still needs
"installable" feel and offline shell.

## Decision

Next.js responsive web app with PWA manifest + service worker; Tailwind
for fast consistent UI; React Native/Expo parked as Phase-4 option.

## Alternatives considered

- Native-first (Expo): store friction + two codebases too early.
- Plain React SPA: loses SSR for fast public pages on 3G.

## Consequences

SSR keeps public pages fast/crawlable; PWA gives install + shell
caching; sharing = URLs (core feature). Trade-off: deep offline scoring
needs careful client design in Phase 2.
