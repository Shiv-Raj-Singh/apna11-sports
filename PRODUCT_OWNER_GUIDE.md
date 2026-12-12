# Product Owner Guide — Apna11 Sports

How to run this project without re-explaining context to Devin. You are
the PO and final approver. The three personas — **Arjun** (developer),
**Kavya** (QA), **Vikram** (review/DevOps) — are Devin skills you invoke
by name.

## The golden rule

**Specs drive the app.** Behaviour changes start as specification
changes. Code only implements what a spec says, after you approve it.

## Everyday operations

### Introduce a new requirement

1. Copy `templates/spec-new-feature.md` into the right domain (or a new
   file under `specs/domains/`).
2. Give requirements IDs from the registered prefix
   (`specs/meta/requirements-standard.md`), starting at the next number.
3. Write acceptance criteria as Given/When/Then — that's what QA tests.
4. Set status `Pending Review` → ask Devin to review → set `Approved`
   and commit, then log it in `decisions/DECISION_LOG.md`.

### Modify an existing requirement

1. Use `templates/spec-modification.md` (or `business-rule-change.md`
   for value changes like squad size).
2. Edit the spec, bump its `version` (patch=editorial, minor=added/
   relaxed, major=behaviour change).
3. Approve + commit + DECISION_LOG entry.
4. See the full worked example: `workflows/examples/squad-size-change.md`.

### Update the knowledge base

KB = conventions/context (`knowledge-base/`), specs = behaviour. Fix KB
articles freely — but if a KB change implies different app behaviour,
that's a **spec change**, not a KB edit. KB-only edits (wording,
conventions) don't trigger code work by design.

### Approve a specification

`status: Approved` in spec frontmatter → commit → DECISION_LOG entry
(decision + rationale). Only `Approved` requirements are implementable.

### Trigger the personas

Start a Devin session in this repo and say:

- **Arjun:** "Run Arjun — implement <REQ-IDs> per spec commit `<sha>`."
- **Kavya:** "Run Kavya — validate PR <#n>, reqs <IDs>, spec `<sha>`,
  commit `<sha>`."
- **Vikram:** "Run Vikram — review PR <#n> + QA sign-off <id>, commit `<sha>`."

Each persona's required inputs are enforced — they'll refuse to start
without them (that's intentional).

### Track progress

- `traceability/requirements.yaml` — status + impl/test/PR links per req.
- PR list on GitHub — stage = labels/comments from handoffs.
- Handoff docs (`templates/handoff-*`) — the audit trail between personas.

### Review test evidence

Kavya's sign-off (`templates/qa-signoff.md`) shows: commit tested, every
acceptance criterion → executed test → result, defect history. Sign-off
is void if the commit changed after it — rerun, by rule.

### Approve a production release

Vikram stops at staging. For production, tell him explicitly:
"Production deploy approved for release <x.y.z>." He'll deploy, smoke
test and update release records — never before your approval.

### Roll back a release

"Vikram, roll back release <x.y.z>." He executes the rollback plan
(prepares one before every release — `templates/rollback-plan.md`).
Scoring data is never deleted during rollback.

### Spot specification drift

- Registry queries in `traceability/README.md`: approved-but-unbuilt,
  tested-but-unspecced, code-without-spec.
- Vikram's review checklist runs these checks on every PR.

### Configure automation later

`workflows/spec-sync.md` designs GitHub Actions + Devin API automation:
diff-detect approved spec changes → dispatch sessions → dedupe. **None
of it is live** — enabling requires: GitHub Actions workflows, a Devin
API key/webhook, branch protection + environment rules. That doc says
what's native vs what needs setup.

## Where things live

| I want… | Location |
|---|---|
| all specs | `specs/INDEX.md` |
| requirement rules/IDs | `specs/meta/requirements-standard.md` |
| my open decisions | `decisions/open-questions.md` |
| decision history | `decisions/DECISION_LOG.md` |
| conventions/context | `knowledge-base/INDEX.md` |
| personas | `.agents/skills/` |
| workflow design | `workflows/` |
| what to build next | `specs/product/backlog.md` |

## Currently open for your input

`decisions/open-questions.md` — ~20 decisions with recommendations.
Biggest: cricket rules defaults (overs, no-ball, LBW, free hit),
squad size, OTP provider + hosting platform at deploy time.
