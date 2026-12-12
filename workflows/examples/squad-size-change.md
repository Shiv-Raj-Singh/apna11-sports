# Worked Example — Squad Size 15 → 18 (illustrative)

**Documentation-only demonstration** of the full requirement lifecycle.
Nothing below was implemented; commits/PRs are hypothetical.

## 1. Spec modification (PO)

PO edits `specs/domains/teams.md` — TEAM-004 default `squadSize`
15 → 18; bumps spec `version` 0.1.0 → 0.1.1 (minor: relaxed rule);
keeps status `Proposed` → submits for review.

## 2. Approval (PO)

After review, frontmatter → `Approved`, commit `f0a1b2c` on main;
decision logged (D-0XX = placeholder for the real decision number):

```
### D-0XX — <date> — Squad size raised to 18
Decision: default squadSize 15 → 18.
Context: first tournament expects larger village squads.
Affects: TEAM-004, playing-XI limits unchanged.
```

## 3. Change detection

`git diff` shows the TEAM-004 heading + default value changed and status
→ Approved. Requirement is now implementable.

## 4. Arjun — impact analysis (hypothetical)

| Area | Impact |
|---|---|
| `squad_members` constraint | reads `tournaments.config.squadSize` — data-driven, likely no schema change |
| Squad UI + validation | hardcoded "15" copy/messages → update |
| Fixture generation | none |
| Scoring | none |
| Tests | squad-limit tests parameterized on 15 → update expectations |
| Traceability | TEAM-004 → files, tests, PR updated |

Implementation plan → small PR `feat(teams): squad limit 18` citing
TEAM-004 + spec commit `f0a1b2c`.

## 5. Kavya — validation (hypothetical)

Scenarios derived from spec (not code): 18th player accepted; 19th
rejected with domain error; existing 16-player squads unaffected;
lock behavior unchanged; audit entries present; organizer override path.
Runs on PR commit `d3e4f5g`; sign-off names that SHA.

## 6. Vikram — review

Checks: spec commit matches approval; config-driven (no magic 18);
migration none needed; audit intact; QA evidence on the exact merge
commit; cost impact nil. Approves → merge → staging smoke
(create squad of 18 via API).

## 7. Release

PO approves production deploy. Release notes: "Squad limit now
configurable; default 18 (D-0XX, TEAM-004)." Traceability updated:
TEAM-004 → Implemented → Tested → Released, PR + release recorded.

## 8. Rollback considerations

Config-only change → rollback = revert commit (no data migration).
If squads already added players 16–18 under the new limit, reverting
requires a decision: keep limit at max(existing squads) — flagged in
release notes; PO decides, never auto-truncate rosters.

## Why this example matters

The spec change — not the code edit — drove everything. Every artifact
(handoff, tests, release note, traceability row) cites TEAM-004 and the
spec commit, so "is the app in sync with specs?" is answerable by query,
not memory.
