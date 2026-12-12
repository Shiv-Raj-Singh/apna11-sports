# Specification Synchronization Design

How the application stays in lockstep with approved specs — what's
**live today** vs **design** for later automation.

## Operating status: manual-by-design (Phase 1)

Persona sessions are triggered manually by the PO. Nothing in this repo
schedules, detects or orchestrates sessions automatically yet — a skill
file is instructions for a session, not a daemon. The automation design
below documents what *would* be configured later.

## The lifecycle

```mermaid
flowchart TD
    A[PO edits spec] --> B[PO approves: frontmatter Approved + commit + DECISION_LOG]
    B --> C[PO triggers Arjun session w/ req IDs + spec commit]
    C --> D[Arjun: impact analysis → implement → PR]
    D --> E[PO triggers Kavya w/ PR + req IDs]
    E -->|defects| D
    E -->|sign-off| F[PO triggers Vikram w/ PR + QA report]
    F --> G[Vikram: review → merge → staging deploy + smoke]
    G --> H[PO approves production]
    H --> I[release + traceability updated]
```

## Change detection — today vs proposed

| Mechanism | Today | Proposed automation |
|---|---|---|
| Spec change detection | PO knows; `git diff` between spec commits shows requirement-level changes | GHA `pull_request`/`push` on `specs/**` → diff job extracts changed `### PREFIX-NNN` headings + frontmatter `version`/`status` transitions |
| KB change detection | Same — but classified first | Classifier job: KB-only diffs → label `kb-editorial` vs `kb-behavioral`; behavioral requires spec change first (specs authoritative) |
| Requirement version tracking | Spec frontmatter `version` + per-req status | Generated `traceability/requirements.yaml` snapshots; CI fails if a req heading disappears without `Deprecated` |
| Spec drift detection | Vikram's review checklist | CI check: code PRs reference Approved req IDs; warn on code changes lacking spec refs |
| Duplicate session prevention | Handoff carries spec commit + PR commit | Workflow dispatch dedupe key = `(req IDs + spec commit SHA)`; GitHub concurrency groups |
| Concurrent changes | One PO, sequential sessions — low risk | Spec-level `version` bump required on every spec diff merge |
| Recovery | Status flags in handoff docs; sessions resumable via `.devin/session-context.md` | Workflow artifacts + re-run; failed stage leaves labeled PR |
| Recursive-loop prevention | Generated docs never trigger specs (specs are PO-edited only) | Path filters exclude `traceability/`, generated files; bot-authored commits marked `[skip-spec-sync]` |

## Automation feasibility map

| Capability | Native Devin | GitHub Actions | Devin API | Manual config | PO approval |
|---|---|---|---|---|---|
| Skill-based personas | ✅ skills invoked per session | — | trigger sessions | — | — |
| Diff specs & extract req changes | session can do it | ✅ diff + regex headings | — | — | — |
| Auto-start Arjun on approved spec change | — | dispatch event | ✅ create session | API key + webhook | recommended |
| PR quality gates | agent runs checks | ✅ required checks | — | branch protection | — |
| Staging deploy | agent can run commands | ✅ deploy job | — | environment protection | — |
| Production release | — | ✅ environment approval | — | required reviewers | ✅ required |

**Honest statement:** none of the automated rows above is configured or
verified. Enabling = (1) GitHub Actions workflows per this design,
(2) a Devin API key + webhook receiver for session creation,
(3) branch protection + environment rules. All documented here as design;
build when manual process proves out.

## Consistency checks (what "in sync" means)

- **Code↔spec:** every implementation PR cites Approved req IDs.
- **Test↔spec:** each Approved req has ≥1 linked test (traceability).
- **Docs↔spec:** KB articles declare `related-specs`; drift review is
  part of Vikram's checklist.
- **Docs never drive code:** generated artifacts (RTM, indexes) can't
  originate behaviour — only PO-approved specs can.
