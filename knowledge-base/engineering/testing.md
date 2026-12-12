---
article: KB-ENG-TESTING
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
related-specs: [SPEC-TESTING]
---

# Testing Conventions

- Frameworks (proposed): Vitest for pure packages, Jest+supertest for API
  integration, Playwright for E2E, axe for a11y — confirm at scaffold.
- Test names include the requirement ID: `SCORE-002_retry_same_key_returns_original`.
- Spec-derived tests beat implementation-derived tests; acceptance
  criteria → test cases is Kavya's path.
- Integration tests run against a real disposable Postgres
  (docker/testcontainers), not mocks of Prisma.
- Scoring-engine tests are pure: table-driven scenario corpus including
  every edge case in cricket-rules.md.
- Never weaken/skip a test to ship; a red test is information.
- Flaky test → quarantine with issue, fix before sign-off.
