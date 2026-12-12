# Persona Handoff Contract

How work moves between Arjun → Kavya → Vikram. Every handoff is a
written artifact (template in `templates/`) — state lives in documents,
not session memory.

## Handoff record (always includes)

| Field | Example |
|---|---|
| Requirement IDs | `TEAM-004`, `TEAM-006` |
| Spec commit | `a1b2c3d` (commit where specs were Approved) |
| Implementation PR / commit | `#12` / `e4f5g6h` |
| Status | what stage, what's pending |
| Evidence | test runs, QA report, review notes |

If the implementation commit changes after QA, Kavya reruns affected
tests against the **new commit SHA** — sign-off names the exact commit.

## Flow

```mermaid
sequenceDiagram
    participant PO
    participant Arjun
    participant Kavya
    participant Vikram
    PO->>Arjun: req IDs + spec commit
    Arjun->>Kavya: dev→QA handoff (PR, reqs, env notes)
    Kavya-->>Arjun: defect report (severity, repro, req IDs) [loop]
    Kavya->>Vikram: QA sign-off (commit SHA, evidence)
    Vikram-->>Arjun: review defects [loop]
    Vikram-->>Kavya: missing coverage [loop]
    Vikram->>PO: release recommendation
    PO->>Vikram: production approval
```

## Escalation rules (all personas)

- Unapproved/ambiguous requirement → stop, ask PO; never guess.
- Spec defect (contradiction, hole) → file OQ, don't patch silently.
- Blocked on infra/credentials → escalate to PO immediately.
- Disagreement on expected behaviour → spec text wins; if spec is silent,
  it's an Open Question, not a judgment call.

## Invocation examples (how the PO triggers)

**Arjun:** "Run Arjun. Implement AUTH-001..003 per spec commit `a1b2c3d`.
Skill: apna11-developer."

**Kavya:** "Run Kavya. Validate PR #12 covering AUTH-001..003, spec commit
`a1b2c3d`, impl commit `e4f5g6h`. Skill: apna11-qa."

**Vikram:** "Run Vikram. Review PR #12 + QA sign-off `qa-2026-01.md`,
commit `e4f5g6h`. Skill: apna11-reviewer-devops."
