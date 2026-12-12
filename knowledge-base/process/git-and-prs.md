---
article: KB-PROC-GIT
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
related-specs: []
---

# Git & PR Conventions

## Branches

- `main` — protected, release-ready.
- `feat/<scope>-<slug>` implementation; `docs/<slug>` documentation;
  `fix/<slug>` fixes.
- One requirement (or tight requirement set) per PR.

## Commits

- Conventional style: `feat(scoring): record deliveries idempotently`.
- Body references requirement IDs: `Implements SCORE-001, SCORE-002`.
- Personal identity only on this repo — never employer accounts/emails.

## Pull requests

- Use `.github/PULL_REQUEST_TEMPLATE.md`.
- Required in PR body: requirement IDs + spec commit, impact analysis
  reference, tests added/changed, traceability updated.
- Arjun opens PRs; Kavya validates; Vikram approves. No self-approval.
- If the PR changes after QA sign-off, the affected tests rerun against
  the new commit (PO decision).

## Protected main rules (when configured)

CI green + Vikram approval required; no force-push; squash merge to keep
history linear.
