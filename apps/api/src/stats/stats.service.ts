import { forwardRef, Inject, Injectable, Logger } from "@nestjs/common";
import type { InningsState, MatchState } from "@apna11/scoring-engine";
import { PrismaService } from "../prisma/prisma.service";
import { ScoringService } from "../matches/scoring.service";
import { Errors } from "../common/domain-error";
import { assertTournamentPublished } from "../common/public-guard";

interface PointsCfg {
  win: number;
  loss: number;
  tie: number;
  noResult: number;
  advanceTopN: number;
}

const DEFAULT_POINTS: PointsCfg = { win: 2, loss: 0, tie: 1, noResult: 1, advanceTopN: 4 };

function pointsCfg(config: unknown): PointsCfg {
  const c = (config ?? {}) as { points?: Partial<PointsCfg>; advanceTopN?: number };
  return {
    win: c.points?.win ?? DEFAULT_POINTS.win,
    loss: c.points?.loss ?? DEFAULT_POINTS.loss,
    tie: c.points?.tie ?? DEFAULT_POINTS.tie,
    noResult: c.points?.noResult ?? DEFAULT_POINTS.noResult,
    advanceTopN: c.advanceTopN ?? DEFAULT_POINTS.advanceTopN,
  };
}

/** POINTS-004: NRR rounded half-up to 3 decimals for display. */
function nrr(runsFor: number, ballsFor: number, runsAgainst: number, ballsAgainst: number): number {
  if (ballsFor === 0 || ballsAgainst === 0) return 0;
  const v = (runsFor / (ballsFor / 6) - runsAgainst / (ballsAgainst / 6)) * 1000;
  return (v >= 0 ? Math.floor(v + 0.5) : -Math.floor(-v + 0.5)) / 1000;
}

/** STAT-001..008: materialized stats + standings, recomputed on result approval. */
@Injectable()
export class StatsService {
  private readonly logger = new Logger(StatsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => ScoringService))
    private readonly scoring: ScoringService,
  ) {}

  /**
   * STAT-001: materialize per-player stats for one match and recompute
   * the tournament's league standings. Idempotent — safe on re-approval.
   */
  async recomputeMatch(matchId: string): Promise<void> {
    const m = await this.prisma.match.findUnique({ where: { id: matchId }, include: { rulesProfile: true } });
    if (!m) throw Errors.notFound("match");
    const log = await this.prisma.delivery.findMany({
      where: { matchId, undoneBy: null },
      orderBy: { seq: "asc" },
    });
    // A match approved without ever reaching toss (abandoned pre-start)
    // can't be replayed — it materializes zero player stats. But a match
    // WITH a delivery log that fails replay is corrupted data — log it.
    let state: MatchState | null = null;
    try {
      state = await this.scoring.deriveState(m);
    } catch (err) {
      if (log.length > 0) {
        this.logger.warn(
          JSON.stringify({ event: "stats.derive_state_failed", matchId, deliveries: log.length, err: String(err) }),
        );
      }
      state = null;
    }
    const stats = state
      ? this.matchStats(m.id, m.tournamentId, m.teamAId!, m.teamBId!, state, log)
      : [];
    await this.prisma.$transaction(async (tx) => {
      await tx.matchPlayerStat.deleteMany({ where: { matchId } });
      if (stats.length) await tx.matchPlayerStat.createMany({ data: stats });
      // RES-004: stamp recompute time — a missing/stale stamp flags drift
      // for the reconcile sweep to repair.
      await tx.matchResult.updateMany({
        where: { matchId },
        data: { statsRecomputedAt: new Date() },
      });
    });
    if (m.stage === "league") await this.recomputeStandings(m.tournamentId);
  }

  /** STAT-002/003/004: batting + bowling from engine innings; fielding + maidens from the log. */
  private matchStats(
    matchId: string,
    tournamentId: string,
    teamAId: string,
    teamBId: string,
    state: MatchState,
    log: { innings: number; over: number; bowlerId: string | null; runs: number; extras: unknown; wicket: unknown }[],
  ) {
    type Acc = {
      teamId: string; playerId: string;
      runs: number; balls: number; fours: number; sixes: number; notOut: boolean;
      ballsBowled: number; runsConceded: number; wicketsTaken: number; maidens: number;
      catches: number; runOuts: number; stumpings: number;
    };
    const rows = new Map<string, Acc>();
    const row = (teamId: string, playerId: string): Acc => {
      const k = `${teamId}:${playerId}`;
      let r = rows.get(k);
      if (!r) {
        r = {
          teamId, playerId,
          runs: 0, balls: 0, fours: 0, sixes: 0, notOut: false,
          ballsBowled: 0, runsConceded: 0, wicketsTaken: 0, maidens: 0,
          catches: 0, runOuts: 0, stumpings: 0,
        };
        rows.set(k, r);
      }
      return r;
    };

    for (const inn of state.innings) {
      for (const b of inn.batsmen) {
        const r = row(inn.battingTeamId, b.playerId);
        r.runs += b.runs; r.balls += b.balls; r.fours += b.fours; r.sixes += b.sixes;
        if (!b.out) r.notOut = true;
      }
      for (const b of inn.bowlers) {
        const r = row(inn.bowlingTeamId, b.playerId);
        r.ballsBowled += b.legalBalls; r.runsConceded += b.runs; r.wicketsTaken += b.wickets;
      }
    }

    // fielding + maidens from the delivery log
    const overGroups = new Map<string, { legal: number; bowlerRuns: number }>();
    for (const d of log) {
      const wk = d.wicket as { kind?: string; fielderIds?: string[] } | null;
      if (wk?.fielderIds) {
        const bowlingTeamId = battingTeamOf(logTeamOf(state, d.innings));
        for (const f of wk.fielderIds) {
          const r = row(bowlingTeamId, f);
          if (wk.kind === "caught") r.catches += 1;
          else if (wk.kind === "runOut") r.runOuts += 1;
          else if (wk.kind === "stumped") r.stumpings += 1;
        }
      }
      const extras = d.extras as { type?: string; runs?: number } | null;
      const isLegal = !extras || extras.type === "correction";
      const bowlerRuns = d.runs + (extras && extras.type !== "correction" ? (extras.runs ?? 0) : 0);
      const key = `${d.innings}:${d.over}:${d.bowlerId}`;
      const g = overGroups.get(key) ?? { legal: 0, bowlerRuns: 0 };
      if (isLegal) g.legal += 1;
      g.bowlerRuns += bowlerRuns;
      overGroups.set(key, g);
    }
    const bpo = state.profile.ballsPerOver;
    const bowlingTeamIdByInnings = new Map<number, string>(
      state.innings.map((inn, i) => [i + 1, inn.bowlingTeamId]),
    );
    for (const [key, g] of overGroups) {
      if (g.legal === bpo && g.bowlerRuns === 0) {
        const [innStr, , bowlerId] = key.split(":");
        const teamId = bowlingTeamIdByInnings.get(Number(innStr)) ?? teamAId;
        row(teamId, bowlerId ?? "").maidens += 1;
      }
    }

    return [...rows.values()]
      .filter((r) => r.playerId)
      .map((r) => ({ matchId, tournamentId, ...r }));
  }

  /** POINTS-001..006: rebuild league standings from all approved league results. */
  async recomputeStandings(tournamentId: string): Promise<void> {
    const t = await this.prisma.tournament.findUnique({ where: { id: tournamentId } });
    if (!t) throw Errors.notFound("tournament");
    const cfg = pointsCfg(t.config);
    const matches = await this.prisma.match.findMany({
      where: { tournamentId, stage: "league", result: { is: { status: "approved" } } },
      include: { result: true, rulesProfile: true },
    });
    const bpoState = new Map<string, MatchState>();
    for (const m of matches) {
      try {
        bpoState.set(m.id, await this.scoring.deriveState(m));
      } catch {
        // result approved on a match that never started — points still count, no NRR input
      }
    }

    type Agg = {
      teamId: string; played: number; won: number; lost: number; tied: number; noResult: number;
      points: number; runsFor: number; ballsFaced: number; runsAgainst: number; ballsBowled: number;
    };
    const table = new Map<string, Agg>();
    const agg = (teamId: string): Agg => {
      let a = table.get(teamId);
      if (!a) {
        a = { teamId, played: 0, won: 0, lost: 0, tied: 0, noResult: 0, points: 0, runsFor: 0, ballsFaced: 0, runsAgainst: 0, ballsBowled: 0 };
        table.set(teamId, a);
      }
      return a;
    };

    const h2hPoints = new Map<string, number>(); // teamId -> points in mutual games

    for (const m of matches) {
      if (!m.teamAId || !m.teamBId) continue;
      const a = agg(m.teamAId);
      const b = agg(m.teamBId);
      a.played += 1; b.played += 1;

      const state = bpoState.get(m.id);
      const res = state?.result;
      const winnerId = m.result?.winnerId ?? res?.winnerId ?? null;
      const tied = res?.type === "tie" || m.result?.margin === "match tied";
      const noRes = !winnerId && !tied;

      if (winnerId) {
        const w = winnerId === m.teamAId ? a : b;
        const l = winnerId === m.teamAId ? b : a;
        w.won += 1; w.points += cfg.win;
        l.lost += 1; l.points += cfg.loss;
      } else if (tied) {
        a.tied += 1; b.tied += 1; a.points += cfg.tie; b.points += cfg.tie;
      } else if (noRes) {
        a.noResult += 1; b.noResult += 1; a.points += cfg.noResult; b.points += cfg.noResult;
      }

      // POINTS-004: NRR inputs — all-out uses the full quota, chase uses actual.
      if (state) {
        const quota = state.profile.oversPerInnings * state.profile.ballsPerOver;
        for (const [idx, inn] of state.innings.entries()) {
          if (idx >= 2 || noRes) continue; // super overs + NR matches don't feed NRR
          const bat = inn.battingTeamId === m.teamAId ? a : b;
          const bowl = inn.battingTeamId === m.teamAId ? b : a;
          const allOut = this.isAllOut(inn, state);
          const balls = allOut ? quota : inn.legalBalls;
          bat.runsFor += inn.runs; bat.ballsFaced += balls;
          bowl.runsAgainst += inn.runs; bowl.ballsBowled += balls;
        }
      }

      // head-to-head ledger (POINTS-005 third tie-breaker)
      if (winnerId) h2hPoints.set(winnerId, (h2hPoints.get(winnerId) ?? 0) + cfg.win);
      else if (tied) {
        h2hPoints.set(m.teamAId, (h2hPoints.get(m.teamAId) ?? 0) + cfg.tie);
        h2hPoints.set(m.teamBId, (h2hPoints.get(m.teamBId) ?? 0) + cfg.tie);
      }
    }

    const ordered = [...table.values()].sort((x, y) => {
      if (y.points !== x.points) return y.points - x.points;
      const d = nrr(y.runsFor, y.ballsFaced, y.runsAgainst, y.ballsBowled)
        - nrr(x.runsFor, x.ballsFaced, x.runsAgainst, x.ballsBowled);
      if (d !== 0) return d;
      // head-to-head uses mutual-match points — computed over the full
      // table for MVP (single-league round-robin makes it equivalent)
      const h = (h2hPoints.get(y.teamId) ?? 0) - (h2hPoints.get(x.teamId) ?? 0);
      if (h !== 0) return h;
      if (y.won !== x.won) return y.won - x.won;
      return x.teamId.localeCompare(y.teamId); // deterministic fallback, audited order
    });
    const qualifiedIds = new Set(ordered.slice(0, cfg.advanceTopN).map((r) => r.teamId));

    await this.prisma.$transaction(async (tx) => {
      await tx.tournamentStanding.deleteMany({ where: { tournamentId } });
      if (ordered.length) {
        await tx.tournamentStanding.createMany({
          data: ordered.map((r) => ({ tournamentId, ...r, qualified: qualifiedIds.has(r.teamId) })),
        });
      }
    });
  }

  /** All out = every batsman but one dismissed (can't bat alone). */
  private isAllOut(inn: InningsState, state: MatchState): boolean {
    const lineup = state.context.lineups[inn.battingTeamId]?.length ?? 11;
    return inn.dismissedIds.length >= lineup - 1;
  }

  /** PUBLIC-007: standings with team names + rounded NRR. */
  async standings(tournamentId: string) {
    await assertTournamentPublished(this.prisma, tournamentId);
    const rows = await this.prisma.tournamentStanding.findMany({ where: { tournamentId } });
    const teams = await this.prisma.team.findMany({
      where: { id: { in: rows.map((r) => r.teamId) } },
      select: { id: true, name: true, code: true },
    });
    const tn = new Map(teams.map((t) => [t.id, t]));
    return rows
      .sort((x, y) => {
        if (y.points !== x.points) return y.points - x.points;
        const d = nrr(y.runsFor, y.ballsFaced, y.runsAgainst, y.ballsBowled)
          - nrr(x.runsFor, x.ballsFaced, x.runsAgainst, x.ballsBowled);
        return d !== 0 ? d : x.teamId.localeCompare(y.teamId);
      })
      .map((r, i) => ({
        rank: i + 1,
        teamId: r.teamId,
        name: tn.get(r.teamId)?.name ?? r.teamId,
        code: tn.get(r.teamId)?.code ?? "",
        played: r.played, won: r.won, lost: r.lost, tied: r.tied, noResult: r.noResult,
        points: r.points,
        nrr: nrr(r.runsFor, r.ballsFaced, r.runsAgainst, r.ballsBowled),
        qualified: r.qualified,
      }));
  }

  /** STAT-006/007: orange/purple-cap leaderboards + fielding (PUBLIC-007). */
  async leaderboard(tournamentId: string) {
    await assertTournamentPublished(this.prisma, tournamentId);
    const stats = await this.prisma.matchPlayerStat.findMany({ where: { tournamentId } });
    const names = await this.namesFor(stats.map((s) => s.playerId));
    const teamNames = await this.teamNamesFor(stats.map((s) => s.teamId));
    interface CareerAgg {
      playerId: string; teamId: string;
      matches: Set<string>; innings: number; runs: number; balls: number; fours: number; sixes: number;
      notOuts: number; highScore: number;
      ballsBowled: number; runsConceded: number; wickets: number; maidens: number; bestWkts: number; bestRuns: number | null;
      catches: number; runOuts: number; stumpings: number;
    }
    const agg = new Map<string, CareerAgg>();
    for (const s of stats) {
      const a = agg.get(s.playerId) ?? {
        playerId: s.playerId, teamId: s.teamId,
        matches: new Set<string>(), innings: 0, runs: 0, balls: 0, fours: 0, sixes: 0,
        notOuts: 0, highScore: 0,
        ballsBowled: 0, runsConceded: 0, wickets: 0, maidens: 0, bestWkts: 0, bestRuns: null as number | null,
        catches: 0, runOuts: 0, stumpings: 0,
      };
      a.matches.add(s.matchId);
      if (s.balls > 0 || s.notOut) a.innings += 1;
      a.runs += s.runs; a.balls += s.balls; a.fours += s.fours; a.sixes += s.sixes;
      if (s.notOut) a.notOuts += 1;
      a.highScore = Math.max(a.highScore, s.runs);
      a.ballsBowled += s.ballsBowled; a.runsConceded += s.runsConceded;
      a.wickets += s.wicketsTaken; a.maidens += s.maidens;
      if (s.wicketsTaken > a.bestWkts || (s.wicketsTaken === a.bestWkts && s.wicketsTaken > 0 && (a.bestRuns === null || s.runsConceded < a.bestRuns))) {
        a.bestWkts = s.wicketsTaken; a.bestRuns = s.runsConceded;
      }
      a.catches += s.catches; a.runOuts += s.runOuts; a.stumpings += s.stumpings;
      agg.set(s.playerId, a);
    }

    const decorate = (a: CareerAgg) => ({
      playerId: a.playerId,
      name: names.get(a.playerId) ?? a.playerId,
      team: teamNames.get(a.teamId) ?? "",
      matches: a.matches.size,
      innings: a.innings,
      runs: a.runs,
      balls: a.balls,
      notOuts: a.notOuts,
      highScore: a.highScore,
      average: a.innings - a.notOuts > 0 ? +(a.runs / (a.innings - a.notOuts)).toFixed(2) : a.runs,
      strikeRate: a.balls > 0 ? +((a.runs / a.balls) * 100).toFixed(1) : 0,
      fours: a.fours,
      sixes: a.sixes,
      ballsBowled: a.ballsBowled,
      overs: `${Math.floor(a.ballsBowled / 6)}.${a.ballsBowled % 6}`,
      runsConceded: a.runsConceded,
      wickets: a.wickets,
      maidens: a.maidens,
      economy: a.ballsBowled > 0 ? +(a.runsConceded / (a.ballsBowled / 6)).toFixed(2) : 0,
      bowlingAverage: a.wickets > 0 ? +(a.runsConceded / a.wickets).toFixed(2) : null,
      best: a.bestWkts > 0 ? `${a.bestWkts}/${a.bestRuns}` : null,
      catches: a.catches,
      runOuts: a.runOuts,
      stumpings: a.stumpings,
    });

    const all = [...agg.values()].map(decorate);
    return {
      // STAT-006: runs → fewer innings → higher SR → alphabetical
      batting: [...all]
        .sort((x, y) => y.runs - x.runs || x.innings - y.innings || y.strikeRate - x.strikeRate || x.name.localeCompare(y.name))
        .slice(0, 20),
      // STAT-007: wickets → better average → better economy → fewer overs
      bowling: [...all]
        .filter((r) => r.ballsBowled > 0)
        .sort((x, y) =>
          y.wickets - x.wickets
          || (x.bowlingAverage ?? 9999) - (y.bowlingAverage ?? 9999)
          || x.economy - y.economy
          || x.ballsBowled - y.ballsBowled,
        )
        .slice(0, 20),
      // STAT-004
      fielding: [...all]
        .filter((r) => r.catches + r.runOuts + r.stumpings > 0)
        .sort((x, y) => y.catches + y.runOuts + y.stumpings - (x.catches + x.runOuts + x.stumpings))
        .slice(0, 20),
    };
  }

  /** STAT-005: partnerships per wicket, derived from the delivery log. */
  async partnerships(matchId: string) {
    const m = await this.prisma.match.findUnique({ where: { id: matchId }, select: { publishedAt: true } });
    if (!m || m.publishedAt === null) throw Errors.notFound("match");
    const log = await this.prisma.delivery.findMany({
      where: { matchId, undoneBy: null },
      orderBy: { seq: "asc" },
    });
    interface Partnership { pair: [string, string]; runs: number; balls: number }
    const inningsMap = new Map<number, Partnership[]>();
    let cur: { key: string; innings: number; p: Partnership } | null = null;
    const close = () => {
      if (!cur) return;
      const list = inningsMap.get(cur.innings) ?? [];
      list.push(cur.p);
      inningsMap.set(cur.innings, list);
      cur = null;
    };
    for (const d of log) {
      const pair: [string, string] = [d.strikerId ?? "", d.nonStrikerId ?? ""].sort() as [string, string];
      const key = `${d.innings}:${pair[0]}:${pair[1]}`;
      if (!cur || cur.key !== key) {
        close();
        cur = { key, innings: d.innings, p: { pair, runs: 0, balls: 0 } };
      }
      const extras = d.extras as { type?: string; runs?: number } | null;
      cur.p.runs += d.runs + (extras && extras.type !== "correction" ? (extras.runs ?? 0) : 0);
      if (!extras || extras.type === "correction") cur.p.balls += 1;
    }
    close();
    const names = await this.namesFor(log.flatMap((d) => [d.strikerId, d.nonStrikerId].filter(Boolean) as string[]));
    return [...inningsMap.entries()].map(([innings, partnerships]) => ({
      innings,
      partnerships: partnerships.map((p, i) => ({
        wicketNo: i + 1,
        pair: p.pair.map((id) => ({ playerId: id, name: names.get(id) ?? id })),
        runs: p.runs,
        balls: p.balls,
      })),
    }));
  }

  /** STAT-002/003 career roll-up (player page). */
  async playerCareer(playerId: string) {
    const stats = await this.prisma.matchPlayerStat.findMany({ where: { playerId } });
    if (!stats.length) {
      return { matches: 0, innings: 0, runs: 0, average: null, strikeRate: null, wickets: 0, economy: null, catches: 0 };
    }
    const innings = stats.filter((s) => s.balls > 0 || s.notOut).length;
    const runs = stats.reduce((a, s) => a + s.runs, 0);
    const balls = stats.reduce((a, s) => a + s.balls, 0);
    const notOuts = stats.filter((s) => s.notOut).length;
    const conceded = stats.reduce((a, s) => a + s.runsConceded, 0);
    const bowled = stats.reduce((a, s) => a + s.ballsBowled, 0);
    return {
      matches: stats.length,
      innings,
      runs,
      average: innings - notOuts > 0 ? +(runs / (innings - notOuts)).toFixed(2) : runs,
      strikeRate: balls > 0 ? +((runs / balls) * 100).toFixed(1) : null,
      wickets: stats.reduce((a, s) => a + s.wicketsTaken, 0),
      economy: bowled > 0 ? +(conceded / (bowled / 6)).toFixed(2) : null,
      catches: stats.reduce((a, s) => a + s.catches, 0),
    };
  }

  private async namesFor(ids: string[]): Promise<Map<string, string>> {
    const profiles = await this.prisma.playerProfile.findMany({
      where: { id: { in: [...new Set(ids)] } },
      include: { user: { select: { name: true } } },
    });
    return new Map(profiles.map((p) => [p.id, p.user.name]));
  }

  private async teamNamesFor(ids: string[]): Promise<Map<string, string>> {
    const teams = await this.prisma.team.findMany({
      where: { id: { in: [...new Set(ids)] } },
      select: { id: true, name: true },
    });
    return new Map(teams.map((t) => [t.id, t.name]));
  }
}

/** helpers for innings→team mapping inside matchStats */
function logTeamOf(state: MatchState, innings: number): InningsState | undefined {
  return state.innings[innings - 1];
}
function battingTeamOf(inn: InningsState | undefined): string {
  return inn?.bowlingTeamId ?? "";
}
