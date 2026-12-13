/**
 * Public API response shapes (SPEC-PUBLIC whitelist fields only).
 * Mirrors the api's public serializers — ids are opaque strings.
 */

export interface TeamRef {
  id?: string;
  name?: string;
  code?: string;
  tbd?: boolean;
  source?: string | null;
}

export interface VenueRef {
  id: string;
  name: string;
  locality: string | null;
}

export interface PublicMatch {
  id: string;
  tournamentId: string;
  stage: string;
  round: number | null;
  stageLabel: string | null;
  startsAt: string | null;
  status: string;
  published?: boolean;
  teamA: TeamRef;
  teamB: TeamRef;
  venue: VenueRef | null;
  result: { winnerId: string | null; margin: string | null; status: string; playerOfMatchId?: string | null } | null;
  toss?: { winnerId: string; decision: string } | null;
  xiCount?: number;
  version?: number;
  card?: MatchCard | null;
  names?: Record<string, string>;
}

export interface BatsmanRow {
  playerId: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  status: string;
  dismissalText?: string;
}

export interface BowlerRow {
  playerId: string;
  overs: string;
  runs: number;
  wickets: number;
  economy: number;
}

export interface InningsCard {
  battingTeamId: string;
  runs: number;
  wickets: number;
  overs: string;
  runRate: number;
  target: number | null;
  batsmen: BatsmanRow[];
  bowlers: BowlerRow[];
  extras: { wides?: number; noBalls?: number; corrections?: number; total?: number };
  fallOfWickets: { score: number; playerId: string; over: string }[];
  currentPartnership?: { runs: number; balls: number } | null;
}

export interface MatchCard {
  phase: string;
  innings: InningsCard[];
  current?: {
    inningsIndex: number;
    strikerId: string | null;
    nonStrikerId: string | null;
    target: number | null;
    requiredRunRate: number | null;
    ballsRemaining: number;
  };
  result?: { winnerId: string | null; margin: string | null } | null;
  awaitingBatsman?: boolean;
  awaitingBowler?: boolean;
  nextBallFreeHit?: boolean;
  commentary?: string;
}

/** STAT-005 — partnerships derived from the delivery log. */
export interface PartnershipInnings {
  innings: number;
  partnerships: {
    wicketNo: number;
    pair: { playerId: string; name: string }[];
    runs: number;
    balls: number;
  }[];
}

export interface CommentaryRow {
  seq: number;
  innings: number;
  over: number;
  ball: number;
  runs: number;
  extras: { type: string; runs: number } | null;
  wicket: { kind: string; outPlayerId: string; fielderIds?: string[] } | null;
  freeHit: boolean;
  note: string | null;
  text: string;
  at: string;
}

export interface Tournament {
  id: string;
  name: string;
  season: string | null;
  village: string | null;
  status: string;
  description: string | null;
  startDate: string | null;
  endDate: string | null;
  announcements?: { id: string; title: string; body: string; publishedAt: string | null }[];
  playerRegOpenAt?: string | null;
  playerRegCloseAt?: string | null;
}

export interface TeamPublic {
  id: string;
  name: string;
  code: string;
  village: string | null;
  logoUrl: string | null;
  status: string;
  tournamentId?: string;
  squad: { playerId: string; name: string; jerseyNo: number | null; jerseyName: string | null; category: string | null }[];
}

export interface PlayerPublic {
  id: string;
  name: string;
  village: string | null;
  battingStyle: string | null;
  bowlingStyle: string | null;
  category: string | null;
  photoUrl: string | null;
}

/** POINTS-001 — materialized league table row (public). */
export interface StandingRow {
  rank: number;
  teamId: string;
  name: string;
  code: string;
  played: number;
  won: number;
  lost: number;
  tied: number;
  noResult: number;
  points: number;
  nrr: number;
  qualified: boolean;
}

/** STAT-006/007 — tournament career leaderboards (public). */
export interface LeaderboardRow {
  playerId: string;
  name: string;
  team: string;
  matches: number;
  innings: number;
  runs: number;
  balls: number;
  notOuts: number;
  highScore: number;
  average: number;
  strikeRate: number;
  fours: number;
  sixes: number;
  ballsBowled: number;
  overs: string;
  runsConceded: number;
  wickets: number;
  maidens: number;
  economy: number;
  bowlingAverage: number | null;
  best: string | null;
  catches: number;
  runOuts: number;
  stumpings: number;
}

export interface Leaderboard {
  batting: LeaderboardRow[];
  bowling: LeaderboardRow[];
  fielding: LeaderboardRow[];
}

/** STAT-002 — career roll-up for the player page. */
export interface PlayerCareer {
  matches: number;
  innings: number;
  runs: number;
  average: number | null;
  strikeRate: number | null;
  wickets: number;
  economy: number | null;
  catches: number;
}
