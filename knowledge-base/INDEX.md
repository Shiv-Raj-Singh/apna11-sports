# Knowledge Base Index

Context, conventions and engineering guidance for Apna11 Sports.
**Authoritative behaviour lives in `specs/`** — the KB never overrides an
approved spec; conflicts must be reported and resolved via review.

Article format: [templates/kb-article.md](../templates/kb-article.md).

## Product & domain

| Article | Scope |
|---|---|
| [Product background](product/background.md) | What Apna11 is, why, first use case |
| [Business terms](glossary/business-terms.md) | Platform vocabulary |
| [Cricket domain](glossary/cricket.md) | Cricket + local tennis-ball conventions |

## Engineering

| Article | Scope |
|---|---|
| [Engineering principles](engineering/principles.md) | Principles + common mistakes |
| [Repository structure](engineering/repo-structure.md) | Monorepo layout, module rules |
| [Coding standards](engineering/coding-standards.md) | TypeScript, backend, frontend |
| [Database conventions](engineering/database.md) | Prisma, migrations, invariants |
| [API & validation](engineering/api-and-validation.md) | REST conventions, DTOs, errors |
| [Security guidelines](engineering/security.md) | AuthZ patterns, secrets, uploads |
| [Testing conventions](engineering/testing.md) | Naming, traceability, tools |

## Process

| Article | Scope |
|---|---|
| [Git & PRs](process/git-and-prs.md) | Branching, commits, PR standards |
| [Known limitations](process/known-limitations.md) | Honest current constraints |
| [Troubleshooting](process/troubleshooting.md) | Ops runbook seeds |
| [Lessons learned](lessons-learned.md) | Append-only post-task lessons |

## Decisions

PO decisions and open questions live in `decisions/` — the KB references
them but does not duplicate them.
