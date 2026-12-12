# Test Plan — <feature / PR scope>

- **Requirement IDs:** <IDs> | **Spec commit:** <sha> | **PR/commit under test:** <sha>
- **Author:** Kavya | **Date:** <YYYY-MM-DD>

## Scope
In: <reqs> | Out: <exclusions>

## Scenarios (derived from acceptance criteria)
| ID | Req | Scenario | Type | Expected (spec cite) |
|---|---|---|---|---|
| TP-01 | SCORE-002 | Retry same key | integration | one delivery only |

## Coverage matrix
- [ ] happy path per criterion
- [ ] boundaries (limits, empty, max)
- [ ] error paths per error contract
- [ ] permission negatives (each denied role tried)
- [ ] concurrency/idempotency (write paths)
- [ ] mobile viewport
- [ ] regression on linked reqs

## Environment
<build/commit, test DB, feature flags>

## Exit criteria
All scenarios executed; defects filed; sign-off decision recorded.
