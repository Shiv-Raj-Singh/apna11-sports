import { applyDelivery, createMatch } from "./engine";
import type { Delivery, MatchContext, MatchState, RulesProfile } from "./types";

/**
 * SCORE design contract: MatchState = f(profile, delivery log).
 * Replays the append-only log; deliveries marked `undoneBy` are skipped
 * (reversal events void them — SCORE-009), never mutated.
 *
 * Determinism guarantee: same (context, profile, log) -> same state.
 */
export function replayMatch(
  context: MatchContext,
  profile: RulesProfile,
  log: Delivery[],
): MatchState {
  let state = createMatch(context, profile);
  for (const d of log) {
    if (d.undoneBy) continue; // reversal voids it
    state = applyDelivery(state, d);
  }
  return state;
}

/**
 * Undo preview — state as if the last `depth` deliveries were reversed.
 * Used by the scorer UI to confirm before writing reversal events.
 */
export function previewUndo(
  context: MatchContext,
  profile: RulesProfile,
  log: Delivery[],
  depth = 1,
): MatchState {
  const active = log.filter((d) => !d.undoneBy);
  const cut = Math.max(0, active.length - depth);
  const effective = active.slice(0, cut);
  return replayMatch(context, profile, effective);
}
