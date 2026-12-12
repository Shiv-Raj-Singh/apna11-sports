---
article: KB-LESSONS
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
related-specs: []
---

# Lessons Learned

Append-only log of approved lessons from completed work. Format:

```
### <date> — <title>
Context: what happened.
Lesson: the reusable takeaway.
Action: where it's now enforced (spec/KB/test).
```

---

### 2026-12-12 — Foundation phase

Context: project started documentation-first via SDD.
Lesson: decisions recorded with classification (Confirmed/Proposed/
Assumption/Open Question) keep the backlog honest without blocking work.
Action: requirement classes formalized in `specs/meta/requirements-standard.md`.

### 2026-12-12 — Turbo cache can mask lint failures (PR #5)

Local `pnpm lint` passed on a stale turbo cache while the committed file
had an unused-import error; CI caught it. **Rule: run `turbo run <task>
--force` (or commit first) before reporting gates green.** Do not report
cached results as executed output.
