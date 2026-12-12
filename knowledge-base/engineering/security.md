---
article: KB-ENG-SEC
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
related-specs: [SPEC-SECURITY, SPEC-AUTH]
---

# Security Guidelines

- Authorization on the server for every non-public route; check scope,
  not just role ("this scorer, this match").
- Public serializers = explicit whitelists; internal DTOs never leak to
  `/public/**`.
- OTP codes hashed at rest, never logged, rate-limited per number + IP.
- Refresh tokens rotate; reuse revokes the family.
- Secrets only via env/config — never in repo, logs, error messages,
  or client bundles. CI runs secret scanning.
- Uploads: validate type/size, re-encode, random names, never trust
  extensions.
- Audit before acting: privileged mutations write `audit_events` in the
  same transaction where feasible.
- When in doubt, fail closed; log the denial.
