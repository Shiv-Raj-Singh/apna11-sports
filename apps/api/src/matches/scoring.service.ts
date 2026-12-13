import { Injectable } from "@nestjs/common";
import {
  EngineError,
  applyDelivery,
  matchCard,
  replayMatch,
} from "@apna11/scoring-engine";
import type {
  Delivery as EngineDelivery,
  MatchCard,
  MatchContext,
  MatchPhase,
  MatchState,
  RulesProfile,
} from "@apna11/scoring-engine";
import type { Match, Delivery, RulesProfile as DbProfile } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { PermissionService, hasPermission } from "../auth/permissions";
import { AuditService } from "../audit/audit.service";
import { DomainError, Errors } from "../common/domain-error";
import { RealtimeService } from "../realtime/realtime.service";
import { describeDelivery } from "./commentary";

export interface DeliveryInput {
  idempotencyKey: string;
  expectedVersion: number;
  innings: number;
  over: number;
  ball: number;
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  runsOffBat: number;
  extras?: { type: "wide" | "noBall" | "correction"; runs: number };
  wicket?: { kind: string; outPlayerId: string; fielderIds?: string[] };
  freeHit?: boolean;
  crossedOnWicket?: boolean;
  note?: string;
}

/** Engine phase -> stored match.status (MATCH-003 states). */
function phaseToStatus(phase: MatchPhase): string {
  switch (phase) {
    case "live": return "live";
    case "inningsBreak": return "inningsBreak";
    case "completed":
    case "tied": return "completed";
    case "abandoned": return "abandoned";
    case "noResult": return "noResult";
  }
}

/** DB rules profile -> engine RulesProfile (RULE-014 pinned per match). */
function toEngineProfile(p: DbProfile): RulesProfile {
  return {
    ballsPerOver: p.ballsPerOver,
    oversPerInnings: p.oversPerInnings,
    playersPerSide: p.playersPerSide,
    bowlerOverCap: p.bowlerOverCap,
    wideRuns: p.wideRuns,
    wideRebowl: p.wideRebowl,
    noBallRuns: p.noBallRuns,
    noBallRebowl: p.noBallRebowl,
    freeHitOnNoBall: p.freeHit,
    freeHitDismissals: p.freeHitDismissals as RulesProfile["freeHitDismissals"],
    lbwEnabled: p.lbwEnabled,
    lastManBatting: p.lastManBatting,
    boundaryFour: p.boundaryFour,
    boundarySix: p.boundarySix,
    allRunOnly: p.allRunOnly,
    crossOnWicket: p.crossOnWicket,
    noConsecutiveOvers: p.noConsecutiveOvers,
    minOversForResult: p.minOversForResult,
    superOverEnabled: p.superOverEnabled,
    superOverOvers: p.superOverOvers,
    superOverWickets: p.superOverWickets,
  };
}

/**
 * The engine renders dismissal text with raw player ids ("c demo-p-05").
 * Swap whitelisted names in before a card leaves the service — public
 * views and the scorer console should never see ids.
 */
export function resolveCardNames(card: MatchCard, names: Map<string, string>): MatchCard {
  for (const inn of card.innings) {
    for (const b of inn.batsmen) {
      if (!b.dismissalText) continue;
      for (const [id, name] of names) {
        if (b.dismissalText.includes(id)) b.dismissalText = b.dismissalText.split(id).join(name);
      }
    }
  }
  return card;
}

function resultMargin(r: MatchState["result"]): string | null {
  if (!r) return null;
  switch (r.type) {
    case "winRuns": return `won by ${r.margin} run${r.margin === 1 ? "" : "s"}`;
    case "winWickets": return `won by ${r.margin} wicket${r.margin === 1 ? "" : "s"}`;
    case "tie": return "match tied";
    case "noResult": return "no result";
    case "abandoned": return "match abandoned";
  }
}

function toEngineDelivery(d: DeliveryInput): EngineDelivery {
  const out: EngineDelivery = {
    innings: d.innings,
    over: d.over,
    ball: d.ball,
    strikerId: d.strikerId,
    nonStrikerId: d.nonStrikerId,
    bowlerId: d.bowlerId,
    runsOffBat: d.runsOffBat,
    idempotencyKey: d.idempotencyKey,
  };
  if (d.extras) out.extras = d.extras;
  if (d.wicket) out.wicket = d.wicket as EngineDelivery["wicket"] & object;
  if (d.freeHit !== undefined) out.freeHit = d.freeHit;
  if (d.crossedOnWicket !== undefined) out.crossedOnWicket = d.crossedOnWicket;
  return out;
}

/** Stored row -> engine log entry (replay skips undoneBy per SCORE-009). */
function rowToEngine(d: Delivery): EngineDelivery {
  const out: EngineDelivery = {
    innings: d.innings,
    over: d.over,
    ball: d.ball,
    strikerId: d.strikerId ?? "",
    nonStrikerId: d.nonStrikerId ?? "",
    bowlerId: d.bowlerId ?? "",
    runsOffBat: d.runs,
    freeHit: d.freeHit,
    crossedOnWicket: d.crossedOnWicket,
    idempotencyKey: d.idempotencyKey,
  };
  if (d.extras) out.extras = d.extras as unknown as EngineDelivery["extras"] & object;
  if (d.wicket) out.wicket = d.wicket as unknown as EngineDelivery["wicket"] & object;
  if (d.undoneBy) out.undoneBy = d.undoneBy;
  return out;
}

type MatchWithProfile = Match & { rulesProfile: DbProfile };

@Injectable()
export class ScoringService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly perms: PermissionService,
    private readonly audit: AuditService,
    private readonly rt: RealtimeService,
  ) {}

  private async mustMatch(matchId: string): Promise<MatchWithProfile> {
    const m = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: { rulesProfile: true },
    });
    if (!m) throw Errors.notFound("match");
    return m;
  }

  /**
   * SCORE-004: writes only from the current designated scorer; tournament
   * admins may step in (matrix). A superseded scorer gets SCORER_SUPERSEDED.
   */
  private async assertWriter(actorId: string, m: MatchWithProfile) {
    if (m.activeScorerId === actorId) return;
    const grants = await this.perms.grantsFor(actorId);
    if (
      grants.some((g) => g.role === "superAdmin" && g.scopeType === "global") ||
      hasPermission(grants, "delivery:create", "tournament", m.tournamentId)
    ) {
      return;
    }
    if (hasPermission(grants, "delivery:create", "match", m.id)) {
      throw Errors.scorerSuperseded();
    }
    throw Errors.forbidden();
  }

  private async engineContext(m: MatchWithProfile): Promise<MatchContext> {
    if (!m.teamAId || !m.teamBId) {
      throw Errors.validationFailed(["both teams must be set before scoring"]);
    }
    if (!m.tossWinnerId || !m.tossDecision) {
      throw Errors.validationFailed(["record the toss first"]);
    }
    const xi = await this.prisma.playingXi.findMany({ where: { matchId: m.id } });
    const lineups: Record<string, string[]> = {};
    for (const row of xi) (lineups[row.teamId] ??= []).push(row.playerId);
    return {
      teamAId: m.teamAId,
      teamBId: m.teamBId,
      lineups,
      toss: { winnerId: m.tossWinnerId, decision: m.tossDecision as "bat" | "field" },
    };
  }

  private async log(m: MatchWithProfile): Promise<EngineDelivery[]> {
    const rows = await this.prisma.delivery.findMany({
      where: { matchId: m.id },
      orderBy: { seq: "asc" },
    });
    return rows.map(rowToEngine);
  }

  /** Replay the log -> derived state (SCORE design contract). */
  async deriveState(m: MatchWithProfile): Promise<MatchState> {
    return replayMatch(await this.engineContext(m), toEngineProfile(m.rulesProfile), await this.log(m));
  }

  private async playerNames(m: MatchWithProfile): Promise<Map<string, string>> {
    const xi = await this.prisma.playingXi.findMany({ where: { matchId: m.id } });
    const profiles = await this.prisma.playerProfile.findMany({
      where: { id: { in: xi.map((x) => x.playerId) } },
      include: { user: { select: { name: true } } },
    });
    return new Map(profiles.map((p) => [p.id, p.user.name]));
  }

  private async nextEventSeq(matchId: string): Promise<number> {
    const last = await this.prisma.matchEvent.findFirst({
      where: { matchId },
      orderBy: { seq: "desc" },
    });
    return (last?.seq ?? 0) + 1;
  }

  private async broadcast(
    m: MatchWithProfile,
    state: MatchState,
    version: number,
    extra: Record<string, unknown>,
    names?: Map<string, string>,
  ) {
    const nm = names ?? (await this.playerNames(m));
    this.rt.matchUpdate(m.id, { version, card: resolveCardNames(matchCard(state), nm), ...extra });
  }

  /**
   * SCORE-001/002/003/004: record one delivery — idempotent, version-
   * checked, transactional, engine-validated, broadcast after commit.
   */
  async recordDelivery(actorId: string, matchId: string, input: DeliveryInput) {
    const m = await this.mustMatch(matchId);
    await this.assertWriter(actorId, m);

    // SCORE-002: retry of a committed write returns the original record.
    const existing = await this.prisma.delivery.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (existing) {
      if (existing.matchId !== matchId) throw Errors.forbidden();
      const state = await this.deriveState(m);
      const nm = await this.playerNames(m);
      return { delivery: existing, version: m.version, card: resolveCardNames(matchCard(state), nm), replayed: true };
    }

    if (m.status !== "live" && m.status !== "inningsBreak") {
      throw Errors.validationFailed([`match status "${m.status}" does not accept deliveries`]);
    }
    const profile = toEngineProfile(m.rulesProfile);
    const log = await this.log(m);
    const prev = replayMatch(await this.engineContext(m), profile, log);
    const engineDelivery = toEngineDelivery(input);

    let next: MatchState;
    try {
      next = applyDelivery(prev, engineDelivery);
    } catch (e) {
      if (e instanceof EngineError) {
        throw Errors.validationFailed([`${e.code}: ${e.message}`]);
      }
      throw e;
    }

    const prevPhase = prev.phase;
    const seq = (await this.prisma.delivery.findFirst({
      where: { matchId },
      orderBy: { seq: "desc" },
      select: { seq: true },
    }))?.seq ?? 0;

    let saved: Delivery;
    try {
      saved = await this.prisma.$transaction(async (tx) => {
        // SCORE-003/004: version bump is conditional + atomic with insert.
        const bumped = await tx.match.updateMany({
          where: { id: matchId, version: input.expectedVersion },
          data: { version: { increment: 1 }, status: phaseToStatus(next.phase) },
        });
        if (bumped.count === 0) {
          throw new DomainError("VERSION_CONFLICT", "match state changed — reload", 409, {
            version: m.version,
          });
        }
        const row = await tx.delivery.create({
          data: {
            matchId,
            seq: seq + 1,
            innings: input.innings,
            over: input.over,
            ball: input.ball,
            strikerId: input.strikerId,
            nonStrikerId: input.nonStrikerId,
            bowlerId: input.bowlerId,
            runs: input.runsOffBat,
            ...(input.extras ? { extras: input.extras as never } : {}),
            ...(input.wicket ? { wicket: input.wicket as never } : {}),
            freeHit: input.freeHit ?? false,
            crossedOnWicket: input.crossedOnWicket ?? false,
            ...(input.note ? { note: input.note } : {}),
            recordedBy: actorId,
            idempotencyKey: input.idempotencyKey,
          },
        });
        // SCORE-006: innings break is an explicit event in the log.
        if (prevPhase === "live" && next.phase === "inningsBreak") {
          const evSeq = await this.nextEventSeq(matchId);
          await tx.matchEvent.create({
            data: {
              matchId,
              seq: evSeq,
              type: "innings_break",
              payload: { innings: next.currentInnings, superOverPending: next.superOverPending },
            },
          });
        }
        // MATCH-006: engine result -> provisional MatchResult row.
        if (next.result) {
          await tx.matchResult.upsert({
            where: { matchId },
            create: {
              matchId,
              winnerId: next.result.winnerId ?? null,
              margin: resultMargin(next.result),
              status: "provisional",
            },
            update: {
              winnerId: next.result.winnerId ?? null,
              margin: resultMargin(next.result),
            },
          });
        }
        return row;
      });
    } catch (e) {
      // SCORE-002: a concurrent write may have committed our key first
      // (P2002 on insert, or its version bump beat ours). If the key
      // exists now, the retry contract says return that record.
      if (isP2002(e) || (e instanceof DomainError && e.code === "VERSION_CONFLICT")) {
        const row = await this.prisma.delivery.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
        });
        if (row) {
          const state = await this.deriveState(m);
          const fresh = await this.mustMatch(matchId);
          const nm2 = await this.playerNames(m);
          return { delivery: row, version: fresh.version, card: resolveCardNames(matchCard(state), nm2), replayed: true };
        }
      }
      throw e;
    }

    const names = await this.playerNames(m);
    const card = resolveCardNames(matchCard(next), names);
    await this.broadcast(m, next, input.expectedVersion + 1, {
      delivery: publicDelivery(saved),
      commentary: describeDelivery(engineDelivery, names),
      idempotencyKey: input.idempotencyKey,
    }, names);
    await this.audit.record({
      actorId,
      action: "delivery.recorded",
      target: matchId,
      after: { seq: saved.seq, innings: saved.innings, over: saved.over, ball: saved.ball },
    });
    return { delivery: saved, version: input.expectedVersion + 1, card, replayed: false };
  }

  /**
   * SCORE-009: reversal event voids the latest undoable delivery — the
   * log is never mutated (OQ-SCORE-01: reversal-only).
   */
  async undo(actorId: string, matchId: string, expectedVersion: number) {
    const m = await this.mustMatch(matchId);
    await this.assertWriter(actorId, m);
    if (m.status !== "live" && m.status !== "inningsBreak") {
      throw Errors.validationFailed([
        `match status "${m.status}" does not accept undo — reopen first`,
      ]);
    }
    const last = await this.prisma.delivery.findFirst({
      where: { matchId, undoneBy: null },
      orderBy: { seq: "desc" },
    });
    if (!last) throw Errors.validationFailed(["nothing to undo"]);

    const profile = toEngineProfile(m.rulesProfile);
    const result = await this.prisma.$transaction(async (tx) => {
      const bumped = await tx.match.updateMany({
        where: { id: matchId, version: expectedVersion },
        data: { version: { increment: 1 } },
      });
      if (bumped.count === 0) {
        throw new DomainError("VERSION_CONFLICT", "match state changed — reload", 409, {
          version: m.version,
        });
      }
      const evSeq = await this.nextEventSeq(matchId);
      const ev = await tx.matchEvent.create({
        data: {
          matchId,
          seq: evSeq,
          type: "reversal",
          payload: { deliveryId: last.id, deliverySeq: last.seq },
        },
      });
      await tx.delivery.update({ where: { id: last.id }, data: { undoneBy: ev.id } });

      // resync status + provisional result from the rewound state
      const ctx = await this.engineContext(m);
      const rows = await tx.delivery.findMany({ where: { matchId }, orderBy: { seq: "asc" } });
      const rewound = replayMatch(ctx, profile, rows.map(rowToEngine));
      const status = phaseToStatus(rewound.phase);
      await tx.match.update({ where: { id: matchId }, data: { status } });
      if (!rewound.result) {
        await tx.matchResult.deleteMany({ where: { matchId, status: "provisional" } });
      }
      return rewound;
    });

    const undoNames = await this.playerNames(m);
    await this.broadcast(m, result, expectedVersion + 1, {
      undone: publicDelivery(last),
    }, undoNames);
    await this.audit.record({
      actorId,
      action: "delivery.undo",
      target: matchId,
      after: { deliveryId: last.id, seq: last.seq },
    });
    return { undone: last, version: expectedVersion + 1, card: resolveCardNames(matchCard(result), undoNames) };
  }

  /** SCORE-005/012: confirmed state + version for scorer resync. */
  async scorerState(actorId: string, matchId: string) {
    const m = await this.mustMatch(matchId);
    await this.assertWriter(actorId, m);
    const state = await this.deriveState(m);
    const tail = await this.prisma.delivery.findMany({
      where: { matchId, undoneBy: null },
      orderBy: { seq: "desc" },
      take: 20,
    });
    // SCORE-007: picker context — XI rosters with names/roles, who is out,
    // and which bowler just finished an over.
    const xi = await this.prisma.playingXi.findMany({ where: { matchId } });
    const names = await this.playerNames(m);
    const tournament = await this.prisma.tournament.findUnique({ where: { id: m.tournamentId } });
    const tc = (tournament?.config ?? {}) as Record<string, unknown>;
    const playingSquadSize = typeof tc.playingSquadSize === "number" ? tc.playingSquadSize : 11;
    // TEAM-006: pre-match lineup editor needs each team's active squad.
    const squadRows = await this.prisma.squadMember.findMany({
      where: { teamId: { in: [m.teamAId, m.teamBId].filter((x): x is string => !!x) }, status: "active" },
      include: { player: { include: { user: { select: { name: true } } } } },
    });
    const squad = (teamId: string | null) =>
      squadRows
        .filter((s) => s.teamId === teamId)
        .map((s) => ({
          playerId: s.playerId,
          name:
            (s.player as { user?: { name?: string } | null } | null)?.user?.name ??
            names.get(s.playerId) ??
            s.playerId,
          role: "player" as const,
        }));
    const inn = state.innings[state.currentInnings];
    const bpo = state.profile.ballsPerOver;
    const roster = (teamId: string | null) =>
      xi.filter((x) => x.teamId === teamId).map((x) => ({
        playerId: x.playerId,
        name: names.get(x.playerId) ?? x.playerId,
        role: x.role ?? "player",
      }));
    const atBreak = m.status === "inningsBreak";
    return {
      version: m.version,
      status: m.status,
      card: resolveCardNames(matchCard(state), names),
      superOverPending: state.superOverPending,
      next: inn
        ? atBreak
          ? { innings: state.currentInnings + 2, over: 0, ball: 1 }
          : {
              innings: state.currentInnings + 1,
              over: Math.floor(inn.legalBalls / bpo),
              ball: (inn.legalBalls % bpo) + 1,
            }
        : null,
      dismissedIds: atBreak ? [] : (inn?.dismissedIds ?? []),
      retiredHurtIds: atBreak ? [] : (inn?.retiredHurtIds ?? []),
      lastBowlerId: atBreak ? null : (tail[0]?.bowlerId ?? null),
      playingSquadSize,
      squads: { teamA: squad(m.teamAId), teamB: squad(m.teamBId) },
      xi: { teamA: roster(m.teamAId), teamB: roster(m.teamBId) },
      names: Object.fromEntries(names),
      lastDeliveries: tail.reverse().map((d) => ({
        seq: d.seq,
        innings: d.innings,
        over: d.over,
        ball: d.ball,
        idempotencyKey: d.idempotencyKey,
      })),
    };
  }

  /** SCORE-011: full event log for organizer/admin (J6 disputes). */
  async history(actorId: string, matchId: string) {
    const m = await this.mustMatch(matchId);
    const grants = await this.perms.grantsFor(actorId);
    const ok =
      grants.some((g) => g.role === "superAdmin" && g.scopeType === "global") ||
      hasPermission(grants, "result:approve", "tournament", m.tournamentId) ||
      hasPermission(grants, "tournament:manage", "tournament", m.tournamentId);
    if (!ok) throw Errors.forbidden();
    const [deliveries, events, audits] = await Promise.all([
      this.prisma.delivery.findMany({ where: { matchId }, orderBy: { seq: "asc" } }),
      this.prisma.matchEvent.findMany({ where: { matchId }, orderBy: { seq: "asc" } }),
      this.prisma.auditEvent.findMany({ where: { target: matchId }, orderBy: { at: "asc" } }),
    ]);
    return {
      deliveries: deliveries.map((d) => ({ ...publicDelivery(d), undoneBy: d.undoneBy })),
      events,
      audits,
    };
  }

  /** Derived card for the public match view (scorecard = derived view). */
  async publicCard(match: MatchWithProfile) {
    const state = await this.deriveState(match);
    const names = await this.playerNames(match);
    return resolveCardNames(matchCard(state), names);
  }

  /** PUBLIC-003: reverse-chronological ball feed — auto text + scorer notes. */
  async commentary(matchId: string) {
    const m = await this.mustMatch(matchId);
    if (m.publishedAt === null) throw Errors.notFound("match");
    const rows = await this.prisma.delivery.findMany({
      where: { matchId, undoneBy: null },
      orderBy: { seq: "desc" },
      take: 80,
    });
    const names = await this.playerNames(m);
    return rows.map((r) => ({
      seq: r.seq,
      innings: r.innings,
      over: r.over,
      ball: r.ball,
      runs: r.runs,
      extras: r.extras,
      wicket: r.wicket,
      freeHit: r.freeHit,
      note: r.note,
      text: describeDelivery(rowToEngine(r), names),
      at: r.createdAt,
    }));
  }
}

function publicDelivery(d: Delivery) {
  return {
    id: d.id,
    seq: d.seq,
    innings: d.innings,
    over: d.over,
    ball: d.ball,
    strikerId: d.strikerId,
    nonStrikerId: d.nonStrikerId,
    bowlerId: d.bowlerId,
    runs: d.runs,
    extras: d.extras,
    wicket: d.wicket,
    freeHit: d.freeHit,
    note: d.note,
    at: d.createdAt,
  };
}

function isP2002(e: unknown): boolean {
  return (
    typeof e === "object" &&
    e !== null &&
    (e as { code?: string }).code === "P2002"
  );
}

export type { MatchWithProfile };
