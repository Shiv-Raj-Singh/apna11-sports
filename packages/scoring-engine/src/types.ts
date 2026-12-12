/**
 * Engine domain types — pure data, no I/O (KB-ENG-PRINCIPLES #4).
 * Implements RULE-* / SCORE-* per specs/domains/cricket-rules.md +
 * live-scoring.md. All state is a deterministic materialization of the
 * delivery log (SCORE design contract).
 */

export type ExtraType = "wide" | "noBall" | "correction";
// byes/leg-byes/penalty have NO engine types (D-011) — the scorer logs
// them as `correction`, which credits team extras only (D-014).

export type DismissalKind =
  | "bowled"
  | "caught"
  | "runOut"
  | "stumped"
  | "hitWicket"
  | "retiredHurt"
  | "retiredOut"
  | "lbw"
  | "handledBall"
  | "obstructingField";

export interface Extra {
  type: ExtraType;
  /** Total extra runs INCLUDING the penalty (wide 1+run => 2). */
  runs: number;
}

export interface Wicket {
  kind: DismissalKind;
  outPlayerId: string;
  fielderIds?: string[];
}

/** One row of the append-only delivery log (SCORE-001). */
export interface Delivery {
  innings: number; // 1-based; super over continues 3,4...
  over: number; // 0-based within innings
  ball: number; // 1-based LEGAL ball index within the over
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  runsOffBat: number;
  extras?: Extra;
  wicket?: Wicket;
  /** Scorer-marked; engine validates it matches derived state (RULE-007). */
  freeHit?: boolean;
  /** Batsmen crossed before a catch (RULE-006 toggle effect). */
  crossedOnWicket?: boolean;
  idempotencyKey: string;
  /** SCORE-009: set when a reversal event voids this delivery. */
  undoneBy?: string;
}

export interface RulesProfile {
  ballsPerOver: number;
  oversPerInnings: number;
  playersPerSide: number;
  bowlerOverCap: number;
  wideRuns: number;
  wideRebowl: boolean;
  noBallRuns: number;
  noBallRebowl: boolean;
  freeHitOnNoBall: boolean;
  freeHitDismissals: DismissalKind[];
  lbwEnabled: boolean;
  lastManBatting: boolean;
  boundaryFour: number;
  boundarySix: number;
  allRunOnly: boolean;
  crossOnWicket: boolean;
  noConsecutiveOvers: boolean;
  minOversForResult: number | null;
  superOverEnabled: boolean;
  superOverOvers: number;
  superOverWickets: number;
}

export interface MatchContext {
  teamAId: string;
  teamBId: string;
  lineups: Record<string, string[]>; // teamId -> playing XI playerIds
  toss: { winnerId: string; decision: "bat" | "field" };
}

export type MatchPhase =
  | "live"
  | "inningsBreak"
  | "completed"
  | "tied"
  | "abandoned"
  | "noResult";

export interface BatsmanScore {
  playerId: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
  retiredHurt: boolean;
  dismissal?: Wicket;
}

export interface BowlerScore {
  playerId: string;
  legalBalls: number;
  runs: number;
  wickets: number;
  wides: number;
  noBalls: number;
}

export interface Partnership {
  runs: number;
  balls: number;
  closedBy?: string; // outPlayerId
}

export interface InningsState {
  battingTeamId: string;
  bowlingTeamId: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  deliveries: Delivery[];
  batsmen: BatsmanScore[];
  bowlers: BowlerScore[];
  extras: { wides: number; noBalls: number; corrections: number };
  partnerships: Partnership[];
  strikerId: string | null;
  nonStrikerId: string | null;
  /** PlayerIds currently dismissed/retired out (cannot bat again). */
  dismissedIds: string[];
  /** Retired-hurt players eligible to return. */
  retiredHurtIds: string[];
  previousOverBowlerId: string | null;
  target: number | null;
  complete: boolean;
  endReason:
    | "oversComplete"
    | "allOut"
    | "targetReached"
    | "declared"
    | null;
}

export interface MatchResult {
  type: "winRuns" | "winWickets" | "tie" | "noResult" | "abandoned";
  winnerId?: string;
  margin?: number; // runs or wickets
}

export interface MatchState {
  phase: MatchPhase;
  context: MatchContext;
  profile: RulesProfile;
  innings: InningsState[];
  currentInnings: number; // index into innings
  nextBallFreeHit: boolean;
  awaitingBatsman: boolean;
  awaitingBowler: boolean;
  result: MatchResult | null;
  /** Super over pending after a tie (RULE-008). */
  superOverPending: boolean;
}
