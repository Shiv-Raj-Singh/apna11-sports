import type { InningsState, MatchState } from "./types";

/** "3.2 overs" style: overs.balls, never decimal overs (KB common mistake). */
export function formatOvers(legalBalls: number, ballsPerOver: number): string {
  return `${Math.floor(legalBalls / ballsPerOver)}.${legalBalls % ballsPerOver}`;
}

export interface ExtrasView {
  wides: number;
  noBalls: number;
  corrections: number; // byes/leg-byes/penalty — manual entries (D-011/D-014)
  total: number;
}

export interface InningsCard {
  battingTeamId: string;
  runs: number;
  wickets: number;
  overs: string;
  runRate: number;
  target: number | null;
  batsmen: {
    playerId: string;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    status: "batting" | "out" | "retiredHurt";
    dismissalText?: string;
  }[];
  bowlers: {
    playerId: string;
    overs: string;
    runs: number;
    wickets: number;
    economy: number;
  }[];
  extras: ExtrasView;
  fallOfWickets: { score: number; playerId: string; over: string }[];
  currentPartnership: { runs: number; balls: number } | null;
}

export interface MatchCard {
  phase: MatchState["phase"];
  innings: InningsCard[];
  current: {
    inningsIndex: number;
    strikerId: string | null;
    nonStrikerId: string | null;
    target: number | null;
    requiredRunRate: number | null;
    ballsRemaining: number;
  };
  result: MatchState["result"];
  awaitingBatsman: boolean;
  awaitingBowler: boolean;
  nextBallFreeHit: boolean;
}

export function inningsCard(inn: InningsState, ballsPerOver: number): InningsCard {
  const oversBowled = inn.legalBalls / ballsPerOver;
  const fow = inn.deliveries
    .filter((d) => d.wicket && d.wicket.kind !== "retiredHurt")
    .map((d) => {
      const idx = inn.deliveries.indexOf(d);
      const score = inn.deliveries
        .slice(0, idx + 1)
        .reduce((s, x) => s + x.runsOffBat + (x.extras?.runs ?? 0), 0);
      return { score, playerId: d.wicket?.outPlayerId ?? "", over: `${d.over + 1}.${d.ball}` };
    });

  const last = inn.partnerships[inn.partnerships.length - 1];
  return {
    battingTeamId: inn.battingTeamId,
    runs: inn.runs,
    wickets: inn.wickets,
    overs: formatOvers(inn.legalBalls, ballsPerOver),
    runRate: oversBowled > 0 ? +(inn.runs / oversBowled).toFixed(2) : 0,
    target: inn.target,
    batsmen: inn.batsmen.map((b) => ({
      playerId: b.playerId,
      runs: b.runs,
      balls: b.balls,
      fours: b.fours,
      sixes: b.sixes,
      status: b.out ? "out" : b.retiredHurt ? "retiredHurt" : "batting",
      ...(b.dismissal ? { dismissalText: describeDismissal(b) } : {}),
    })),
    bowlers: inn.bowlers.map((b) => ({
      playerId: b.playerId,
      overs: formatOvers(b.legalBalls, ballsPerOver),
      runs: b.runs,
      wickets: b.wickets,
      economy: b.legalBalls > 0 ? +(b.runs / (b.legalBalls / ballsPerOver)).toFixed(2) : 0,
    })),
    extras: {
      ...inn.extras,
      total: inn.extras.wides + inn.extras.noBalls + inn.extras.corrections,
    },
    fallOfWickets: fow,
    currentPartnership:
      !inn.complete && last && last.closedBy === undefined
        ? { runs: last.runs, balls: last.balls }
        : null,
  };
}

function describeDismissal(b: { dismissal?: { kind: string; fielderIds?: string[] } }): string {
  const d = b.dismissal;
  if (!d) return "";
  const fielder = d.fielderIds?.[0];
  switch (d.kind) {
    case "bowled": return "b";
    case "caught": return fielder ? `c ${fielder}` : "c";
    case "runOut": return fielder ? `run out (${fielder})` : "run out";
    case "stumped": return fielder ? `st ${fielder}` : "st";
    case "hitWicket": return "hit wicket";
    case "retiredHurt": return "retired hurt";
    case "retiredOut": return "retired out";
    case "lbw": return "lbw";
    default: return d.kind;
  }
}

/** Public scorecard view — the broadcast material (SCORE/realtime spec). */
export function matchCard(state: MatchState): MatchCard {
  const inn = state.innings[state.currentInnings];
  const bpo = state.profile.ballsPerOver;
  const oversLimit =
    (state.currentInnings >= 2 ? state.profile.superOverOvers : state.profile.oversPerInnings) *
    bpo;
  const ballsRemaining = inn ? Math.max(0, oversLimit - inn.legalBalls) : 0;
  const runsNeeded = inn?.target != null ? inn.target - inn.runs : null;
  return {
    phase: state.phase,
    innings: state.innings.map((i) => inningsCard(i, bpo)),
    current: {
      inningsIndex: state.currentInnings,
      strikerId: inn?.strikerId ?? null,
      nonStrikerId: inn?.nonStrikerId ?? null,
      target: inn?.target ?? null,
      requiredRunRate:
        runsNeeded !== null && ballsRemaining > 0
          ? +(runsNeeded / (ballsRemaining / bpo)).toFixed(2)
          : null,
      ballsRemaining,
    },
    result: state.result,
    awaitingBatsman: state.awaitingBatsman,
    awaitingBowler: state.awaitingBowler,
    nextBallFreeHit: state.nextBallFreeHit,
  };
}
