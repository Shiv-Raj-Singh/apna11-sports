---
spec: SPEC-AUCTION
title: Player Auction (Optional Module)
version: 0.1.0
status: Proposed
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
domains: [AUCTION]
---

# Player Auction — Optional Module

**Not in MVP.** Specified now so the data model doesn't block it later.
Enabled per tournament; alternative to direct team assignment.

## Requirements (draft level)

### AUCTION-001 — Player pool
- **Status:** Proposed | **Priority:** P2 | **Class:** Future Enhancement
- Approved, teamless tournament registrations form the auction pool,
  grouped by category (batsman/bowler/all-rounder/WK).

### AUCTION-002 — Purse & base price
- **Status:** Proposed | **Priority:** P2 | **Class:** Future Enhancement
- Each team gets a virtual purse (configurable points, not real money);
  each player has a base price (by category or individual).

### AUCTION-003 — Live bidding
- **Status:** Proposed | **Priority:** P2 | **Class:** Future Enhancement
- Sequential per player; real-time bids over Socket.IO; concurrent-bid
  protection via serialized bid processing per player lot (server
  ordering authoritative, optimistic-lock on purse).
- Timer per lot, configurable; final call mechanics (going once/twice).

### AUCTION-004 — Outcomes
- **Status:** Proposed | **Priority:** P2 | **Class:** Future Enhancement
- Sold → squad + purse debit; unsold → optional re-auction round;
  retained players (pre-auction squad keeps, fixed price) supported.

### AUCTION-005 — Squad restrictions during auction
- **Status:** Proposed | **Priority:** P2 | **Class:** Future Enhancement
- Enforce squad size, category quotas, purse limits live during bidding.

### AUCTION-006 — Public auction dashboard
- **Status:** Proposed | **Priority:** P2 | **Class:** Future Enhancement
- Spectator view: current lot, bid history, purse state — no auth.

## Deferred questions (record when module activates)

- Remote/online vs in-room bidding? Proxy bids? Bid increments (fixed
  ladder vs free)? Undo a sale? These need organizer input from a real
  auction before build.
