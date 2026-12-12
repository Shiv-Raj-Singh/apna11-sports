# AGENTS.md — Apna11 Sports

Shared instructions for every AI engineering session in this repository.
Persona-specific behaviour lives in `.agents/skills/`. Product behaviour
is defined by the approved specifications in `specs/` — those are
authoritative. This file defines how work is done here.

## Project identity

Apna11 Sports — "Apna Maidan, Apni Pehchaan" — is a grassroots cricket
tournament management platform for villages and local communities in
India. Product Owner and final approver: **Shiv Raj Singh**. This is a
personal project: use personal GitHub/Devin resources only; never use
employer accounts, emails, cloud accounts or credentials.

## How this repository works

- **Specification-driven development.** Application behaviour is changed
  by changing an `Approved` specification, never the other way around.
  Specs live in `specs/` (see `specs/INDEX.md`); requirement format and
  lifecycle are defined in `specs/meta/requirements-standard.md`.
- **Knowledge base.** Conventions, terminology and engineering guidance
  live in `knowledge-base/` (see `knowledge-base/INDEX.md`). The KB is
  guidance, not authority — if KB and an approved spec conflict, the spec
  wins and the conflict must be reported.
- **Every requirement has a stable ID** (e.g. `SCORE-014`). Reference
  requirement IDs in commits, PRs, tests, handoffs and the traceability
  registry (`traceability/requirements.yaml`).
- **Personas.** Three skills model the engineering lifecycle:
  - `apna11-developer` (Arjun) — implements approved requirements.
  - `apna11-qa` (Kavya) — validates independently against specs.
  - `apna11-reviewer-devops` (Vikram) — reviews, releases, deploys.
  Invocation examples and the handoff contract: `workflows/persona-handoff.md`.
- **Workflow.** Spec change → approval → Arjun → PR → Kavya → Vikram →
  staging → PO-approved production release. Full design:
  `workflows/spec-sync.md`.

## Engineering rules

1. Implement only requirements whose status is `Approved` (or that the PO
   explicitly authorises). Treat `Proposed`/`Assumption`/`Open Question`
   items as undecided.
2. Do not implement application logic until the PO approves the initial
   specification set.
3. Minimal, focused changes. Follow `knowledge-base/engineering/` conventions.
4. Never weaken or delete tests to make a build pass.
5. Never commit secrets, tokens or personal data. Scoring, auth and any
   future financial logic are **critical**: extra rigour applies
   (`specs/testing/test-strategy.md`).
6. Stack baseline (see ADRs in `decisions/adr/`): TypeScript strict,
   pnpm + Turborepo monorepo, NestJS API, Next.js PWA + Tailwind,
   PostgreSQL + Prisma, Socket.IO. Do not change major stack choices
   without an ADR and PO approval.
7. Commits: conventional-commit style (`feat(scope): ...`), reference
   requirement IDs in the body. Branching: `knowledge-base/process/git-and-prs.md`.
8. Do not push, deploy or message external parties without explicit
   PO approval in the current session.

## Session hygiene

- Read `PRODUCT_OWNER_GUIDE.md` if you are unsure who approves what.
- Before coding, read the relevant approved spec + `traceability/` to
  confirm status and dependencies.
- After implementation work, update `traceability/requirements.yaml`
  links (files, tests, PR).
- Keep `AGENTS.md` and the KB truthful — update them when conventions change.
