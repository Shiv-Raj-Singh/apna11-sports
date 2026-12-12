---
article: KB-GLOSSARY-CRICKET
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
related-specs: [SPEC-RULES, SPEC-SCORING, SPEC-POINTS]
---

# Cricket Domain Knowledge

## Standard terms

Innings, over, delivery/ball, striker/non-striker, extras (wide, no-ball,
bye, leg-bye, penalty), dismissals (bowled, caught, run out, stumped,
LBW, hit wicket, retired), free hit, super over, DLS, NRR, partnership,
maiden, economy, strike rate.

## Tennis-ball / local conventions (India)

Local rules vary by tournament — the rules engine treats them as config
(RULE-002). Common patterns:

- 6–20 overs per innings; 10 is common.
- **No LBW** (umpire judgement is informal) — profile-gated.
- No-ball often costs 1–2 runs + free hit; some play "no extra ball".
- **Current runner** — injured batsman keeps a runner.
- **Last-man batting** — last player bats alone, can score in a
  restricted way (off by default, RULE-010).
- **One-tip-one-hand** catch — taken one-handed after one bounce (rare,
  config flag).
- Boundary-free grounds → "all runs count" mode.
- Bowling restrictions: max ~1/5 of overs per bowler.
- Rain handling is informal: share points or replay — no DLS.

## Rules-engine implications

- Anything "everyone knows" locally must be explicit config — defaults
  are Proposed until the PO confirms the tournament's actual rules.
- Engine must reject nonsensical combos (e.g. LBW disabled + LBW
  dismissal recorded) with typed violations, not silent acceptance.

## Gotchas for implementers

- Overs are base-6 ball counts: 3.2 overs = 20 balls, not 3.333.
- NRR uses balls internally; "all out early" still divides by full quota
  (POINTS-004).
- Strike rotation interacts with everything: odd run, over end, catch
  cross toggle, free hit aftermath.
