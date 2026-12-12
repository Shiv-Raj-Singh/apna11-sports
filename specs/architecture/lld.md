---
spec: SPEC-LLD
title: Low-Level Design
version: 0.1.0
status: Approved
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# Low-Level Design (initial)

Focused detail only where risk lives: scoring engine internals, delivery
write path, authZ evaluation. Other modules follow NestJS conventions.

## 1. scoring-engine package (`packages/scoring-engine`)

Pure TypeScript, zero I/O dependencies.

```ts
interface RulesProfile { /* RULE-002 params, versioned */ }
interface DeliveryInput { /* batsman, bowler, runs, extras, wicket… */ }
interface MatchState { /* innings[], current batting/bowling, result… */ }

createMatch(profile, playingXIs): MatchState
applyDelivery(state, delivery): MatchState | RuleViolation
applyUndo(state): MatchState
replayMatch(profile, events[]): MatchState
isLegalSelection(state, player, role): boolean  // bowler limits etc.
```

- `applyDelivery` validates (bowler legality, innings phase) then
  transitions state; violations return typed errors, never throw.
- `replayMatch` powers: state rebuild, audit verification, tests.
- Test suite = scenario corpus (edge cases listed in cricket-rules.md).

## 2. Delivery write path (`matches` module)

```pseudo
POST /matches/{id}/deliveries (key, expectedVersion, delivery)
tx:
  lock match row (SELECT ... FOR UPDATE)
  if delivery_exists(key): return existing            # idempotent replay
  if match.version != expectedVersion: 409 + state    # concurrency
  if caller != active_scorer: 403 SCORER_SUPERSEDED
  engine.validate(delivery) -> 422 on rule violation
  insert delivery; update denormalized totals; version++
commit
post-commit: emit match:{id}:update(version, publicScorecard)
```

Why row-lock + version both: the lock serializes writes; the version
gives clients a resync cursor and detects scorer staleness.

## 3. Authorization evaluation (`auth` module)

```pseudo
authorize(user, "delivery:create", {matchId}):
  grants = role_grants where userId and scope covers matchId
  scorer check: match.activeScorerId == user.playerId
```

Scope hierarchy: `global > tournament > team > match > self`.
Grants table: `(userId, role, scopeType, scopeId)`. Every grant/revoke
audited. Cached per-request only (no cross-request cache — stale
permissions are a scoring-correctness bug).

## 4. Undo mechanics

`undo` inserts a `reversal` event referencing the last undoable event.
Materialized state = replay skipping reversed items. Audit shows both
original and reversal — log is never rewritten.

## 5. Public read models

`/public` module queries denormalized tables
(`match_scorecard_view`, `points_table_view`, `leaderboard_view`)
rebuilt on result approval / match events. Public DTOs are separate
types — compile-time guarantee against field leaks.

## 6. Realtime gateway

One Socket.IO namespace `/public` + `/scorer`. Emission happens via a
post-commit hook in `matches` — never inside the transaction.

## 7. Pending-queue client contract (scorer UI)

IndexedDB store `pendingDeliveries{key, matchId, payload, attempts}`.
Sync loop: FIFO retry → on ack mark confirmed → fetch `?version=` if
behind. UI badge shows pending count.
