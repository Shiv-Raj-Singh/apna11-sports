/** Typed engine errors — stable codes (KB-ENG-CODING). */
export type EngineErrorCode =
  | "BOWLER_OVER_CAP"
  | "BOWLER_CONSECUTIVE"
  | "INVALID_STRIKER"
  | "INVALID_NON_STRIKER"
  | "INVALID_BOWLER"
  | "BATSMAN_OUT"
  | "BATSMAN_ALREADY_BATSMAN"
  | "BALL_SEQUENCE"
  | "INNINGS_CLOSED"
  | "MATCH_OVER"
  | "DISMISSAL_NOT_ALLOWED_ON_FREE_HIT"
  | "DISMISSAL_DISABLED"
  | "FREE_HIT_FLAG_MISMATCH"
  | "PLAYER_NOT_IN_XI"
  | "EXTRA_TYPE_UNSUPPORTED";

export class EngineError extends Error {
  constructor(
    public readonly code: EngineErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "EngineError";
  }
}
