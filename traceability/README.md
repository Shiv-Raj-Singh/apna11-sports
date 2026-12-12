# Requirement Traceability Framework

Machine-readable links between requirements and everything that
implements, tests and releases them.

## Sources of truth (no manual duplication)

| Data | Lives in | How it's captured |
|---|---|---|
| Requirement IDs + status + class | `specs/domains/*.md`, `cross-cutting/*.md` headings | Parsed from `### PREFIX-NNN — Title` + `**Status:**` line |
| Spec version | spec frontmatter | parsed |
| Tests | test files | req IDs inside test names (`SCORE-002_...`) — grep-scanned |
| Implementation files | git | PR diffs + handoffs cite req IDs; registry accumulates |
| PRs / releases | git + GitHub | recorded in handoffs and release notes |

`requirements.yaml` is **generated** (script: scan specs + test names +
handoff records). Hand-edit only `links` sections that automation can't
infer yet (files, PRs pre-CI).

## Registry format

```yaml
- id: TEAM-004
  title: Squad management
  spec: specs/domains/teams.md
  specVersion: 0.1.0
  status: Proposed        # mirrors spec; drift = spec wins
  class: Confirmed
  dependsOn: [TOURNAMENT-001]
  links:
    files: []             # impl files (filled by Arjun/PRs)
    endpoints: []
    entities: [squad_members]
    unitTests: []
    integrationTests: []
    e2eTests: []
    prs: []
    qaSignoff: null
    review: null            # Vikram's review report / verdict ref
    release: null
```

## Questions the framework answers

| Query | Method |
|---|---|
| Approved but unimplemented | `status=Approved` and `links.files` empty |
| Implemented but untested | files non-empty and all test lists empty |
| Tests without requirements | test-name scan → IDs not in registry |
| Code without spec | PR diff vs cited req IDs (Vikram gate) |
| Deprecated but referenced | `status=Deprecated` with non-empty links |
| Stale docs | spec `last-reviewed` older than dependent spec changes |
| Spec drift | impl PR touches files linked to reqs it doesn't cite |

## Tooling

Phase 1: a small Node script `pnpm trace:scan` (to be written with the
first code milestone — it needs test files to exist). Until then the
registry is maintained by persona updates and validated manually.
