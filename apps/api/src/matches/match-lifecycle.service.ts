import { forwardRef, Inject, Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { PermissionService, assertPermission, hasPermission } from "../auth/permissions";
import { AuditService } from "../audit/audit.service";
import { Errors } from "../common/domain-error";
import { FixturesService, publicMatch } from "../fixtures/fixtures.service";
import { ScoringService } from "./scoring.service";
import { StatsService } from "../stats/stats.service";

/** MATCH-003 legal transitions. */
const TRANSITIONS: Record<string, string[]> = {
  scheduled: ["toss", "abandoned"],
  toss: ["live", "abandoned"],
  live: ["inningsBreak", "completed", "abandoned", "noResult"],
  inningsBreak: ["live", "completed", "abandoned", "noResult"],
  completed: ["resultApproved"],
  abandoned: [],
  noResult: ["resultApproved"],
  resultApproved: [],
};

@Injectable()
export class MatchLifecycleService {
  private readonly logger = new Logger(MatchLifecycleService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly perms: PermissionService,
    private readonly audit: AuditService,
    @Inject(forwardRef(() => FixturesService))
    private readonly fixtures: FixturesService,
    private readonly scoring: ScoringService,
    @Inject(forwardRef(() => StatsService))
    private readonly stats: StatsService,
  ) {}

  /** Scorer (match-scoped delivery:create) or tournament admin stepping in. */
  private async assertMatchActor(actorId: string, matchId: string, tournamentId: string) {
    const grants = await this.perms.grantsFor(actorId);
    const ok =
      grants.some((g) => g.role === "superAdmin" && g.scopeType === "global") ||
      hasPermission(grants, "delivery:create", "match", matchId) ||
      hasPermission(grants, "delivery:create", "tournament", tournamentId);
    if (!ok) throw Errors.forbidden();
  }

  private async nextSeq(matchId: string): Promise<number> {
    const last = await this.prisma.matchEvent.findFirst({ where: { matchId }, orderBy: { seq: "desc" } });
    return (last?.seq ?? 0) + 1;
  }

  private async event(matchId: string, type: string, payload: object) {
    const seq = await this.nextSeq(matchId);
    return this.prisma.matchEvent.create({ data: { matchId, seq, type, payload } });
  }

  /** MATCH-001: toss winner + decision; editable until first delivery. */
  async recordToss(actorId: string, matchId: string, winnerId: string, decision: "bat" | "field") {
    const m = await this.mustMatch(matchId);
    await this.assertMatchActor(actorId, matchId, m.tournamentId);
    const delivered = await this.prisma.delivery.findFirst({ where: { matchId } });
    if (delivered) throw Errors.validationFailed(["toss is locked once play begins"]);
    if (winnerId !== m.teamAId && winnerId !== m.teamBId) {
      throw Errors.validationFailed(["toss winner must be one of the two teams"]);
    }
    const updated = await this.prisma.match.update({
      where: { id: matchId },
      data: {
        tossWinnerId: winnerId,
        tossDecision: decision,
        ...(m.status === "scheduled" ? { status: "toss" } : {}),
      },
    });
    await this.event(matchId, "toss", { winnerId, decision });
    await this.audit.record({ actorId, action: "match.toss", target: matchId, after: { winnerId, decision } });
    return updated;
  }

  /** MATCH-002/003: start play — requires toss + both XIs locked. */
  async start(actorId: string, matchId: string) {
    const m = await this.mustMatch(matchId);
    await this.assertMatchActor(actorId, matchId, m.tournamentId);
    this.assertTransition(m.status, "live");
    if (!m.tossWinnerId) throw Errors.validationFailed(["record the toss first"]);
    const xi = await this.prisma.playingXi.findMany({ where: { matchId } });
    const teams = new Set(xi.map((x) => x.teamId));
    if (!teams.has(m.teamAId!) || !teams.has(m.teamBId!)) {
      throw Errors.validationFailed(["both teams must submit a playing XI before play begins"]);
    }
    const updated = await this.transitionTo(actorId, m, "live", {});
    return updated;
  }

  /** MATCH-003 generic transition (innings break, abandon, no-result). */
  async transition(actorId: string, matchId: string, to: string) {
    const m = await this.mustMatch(matchId);
    await this.assertMatchActor(actorId, matchId, m.tournamentId);
    this.assertTransition(m.status, to);
    return this.transitionTo(actorId, m, to, {});
  }

  private assertTransition(from: string, to: string) {
    if (!(TRANSITIONS[from] ?? []).includes(to)) {
      throw Errors.validationFailed([`cannot move match from ${from} to ${to}`]);
    }
  }

  private async transitionTo(actorId: string, m: { id: string; status: string }, to: string, extra: object) {
    const updated = await this.prisma.match.update({
      where: { id: m.id },
      data: { status: to, version: { increment: 1 }, ...extra },
    });
    await this.event(m.id, "status_change", { from: m.status, to });
    await this.audit.record({ actorId, action: `match.${to}`, target: m.id, before: { status: m.status }, after: { status: to } });
    return updated;
  }

  /** MATCH-004: interruption start (open window) / end (resume in place). */
  async interruption(actorId: string, matchId: string, kind: "start" | "end", reason: string) {
    const m = await this.mustMatch(matchId);
    await this.assertMatchActor(actorId, matchId, m.tournamentId);
    if (m.status !== "live") throw Errors.validationFailed(["interruptions only apply while live"]);
    const last = await this.prisma.matchEvent.findFirst({
      where: { matchId, type: "interruption" },
      orderBy: { seq: "desc" },
    });
    const openPhase = (last?.payload as { phase?: string } | null)?.phase === "start";
    if (kind === "start" && openPhase) throw Errors.validationFailed(["an interruption is already open"]);
    if (kind === "end" && !openPhase) throw Errors.validationFailed(["no open interruption to end"]);
    const ev = await this.event(matchId, "interruption", { phase: kind, reason });
    await this.audit.record({ actorId, action: `match.interruption.${kind}`, target: matchId, after: { reason } });
    return ev;
  }

  /** MATCH-006: compute provisional result via engine replay (SCORE-009). */
  async computeResult(actorId: string, matchId: string) {
    const m = await this.mustMatch(matchId);
    await this.assertMatchActor(actorId, matchId, m.tournamentId);
    if (m.status !== "completed" && m.status !== "noResult") {
      throw Errors.validationFailed(["result is computed once the match reaches a terminal state"]);
    }
    const existing = await this.prisma.matchResult.findUnique({ where: { matchId } });
    if (existing?.status === "approved") throw Errors.validationFailed(["result is already approved"]);
    // Engine replay lives in the scoring epic; here we persist a provisional
    // shell that Epic 5 fills with the engine-derived winner/margin.
    const result = existing
      ? existing
      : await this.prisma.matchResult.create({ data: { matchId, status: "provisional" } });
    return result;
  }

  /** MATCH-007: approve → match locks → knockout propagation (FIXTURE-007). */
  async approveResult(actorId: string, matchId: string, winnerId?: string, margin?: string) {
    const m = await this.mustMatch(matchId);
    await assertPermission(this.perms, actorId, "result:approve", "tournament", m.tournamentId);
    const result = await this.prisma.matchResult.findUnique({ where: { matchId } });
    if (!result) throw Errors.validationFailed(["compute the provisional result first"]);
    if (result.status === "approved") throw Errors.validationFailed(["result already approved"]);
    if (winnerId !== undefined && winnerId !== m.teamAId && winnerId !== m.teamBId) {
      throw Errors.validationFailed(["winner must be one of the two teams"]);
    }
    const loserId = winnerId ? (winnerId === m.teamAId ? m.teamBId : m.teamAId) : null;
    const approved = await this.prisma.matchResult.update({
      where: { matchId },
      data: {
        ...(winnerId !== undefined ? { winnerId } : {}),
        ...(margin !== undefined ? { margin } : {}),
        status: "approved",
        approvedBy: actorId,
        approvedAt: new Date(),
      },
    });
    await this.transitionTo(actorId, m, "resultApproved", {});
    const propagated = await this.fixtures.propagateResult(matchId, winnerId ?? result.winnerId, loserId);
    // STAT-001: stats + standings materialize on approval (idempotent).
    // RES-003: a recompute failure must not fail the approval — the result
    // already committed; the reconcile sweep repairs the missing stamp.
    let statsRecomputed = true;
    try {
      await this.stats.recomputeMatch(matchId);
    } catch (err) {
      statsRecomputed = false;
      this.logger.warn(
        JSON.stringify({ event: "stats.recompute_failed", matchId, healing: "reconcile-sweep", err: String(err) }),
      );
    }
    await this.audit.record({ actorId, action: "match.result_approved", target: matchId, after: { winnerId, margin, propagated, statsRecomputed } });
    return { result: approved, propagated };
  }

  /** STAT-008: organizer selects Player of the Match (audited). */
  async setPlayerOfMatch(actorId: string, matchId: string, playerId: string) {
    const m = await this.mustMatch(matchId);
    await assertPermission(this.perms, actorId, "result:approve", "tournament", m.tournamentId);
    const result = await this.prisma.matchResult.findUnique({ where: { matchId } });
    if (!result) throw Errors.validationFailed(["no result yet"]);
    const xi = await this.prisma.playingXi.findFirst({ where: { matchId, playerId } });
    if (!xi) throw Errors.validationFailed(["player must be in the match XI"]);
    const before = result.playerOfMatchId;
    await this.prisma.matchResult.update({
      where: { matchId },
      data: { playerOfMatchId: playerId },
    });
    await this.audit.record({ actorId, action: "match.potm_set", target: matchId, before: { playerId: before }, after: { playerId } });
    return { playerOfMatchId: playerId };
  }

  /** MATCH-007: reopening a completed match — audited admin action. */
  async reopen(actorId: string, matchId: string, reason: string) {
    const m = await this.mustMatch(matchId);
    await assertPermission(this.perms, actorId, "result:approve", "tournament", m.tournamentId);
    if (m.status !== "completed" && m.status !== "resultApproved") {
      throw Errors.validationFailed(["only a completed or approved match can be reopened"]);
    }
    await this.prisma.matchResult.update({ where: { matchId }, data: { status: "provisional", approvedBy: null, approvedAt: null } }).catch(() => {});
    const updated = await this.prisma.match.update({ where: { id: matchId }, data: { status: "live", version: { increment: 1 } } });
    await this.event(matchId, "reversal", { reason });
    await this.audit.record({ actorId, action: "match.reopened", target: matchId, after: { reason } });
    return updated;
  }

  private async mustMatch(matchId: string) {
    const m = await this.prisma.match.findUnique({ where: { id: matchId } });
    if (!m) throw Errors.notFound("match");
    return m;
  }

  /** MATCH-008: public match view — shareable stable URL target. */
  async getPublic(matchId: string) {
    const m = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: { teamA: true, teamB: true, venue: true, result: true, rulesProfile: true },
    });
    // unpublished fixtures stay draft-invisible (FIXTURE-002), id-known or not
    if (!m || m.publishedAt === null) throw Errors.notFound("match");
    const xi = await this.prisma.playingXi.findMany({ where: { matchId } });
    // scorecard is a derived view — attached only once play has begun
    const hasDeliveries = await this.prisma.delivery.findFirst({ where: { matchId }, select: { id: true } });
    const card = hasDeliveries ? await this.scoring.publicCard(m) : null;
    // whitelisted names for scorecard/commentary rendering (PUBLIC-002/006)
    const profiles = xi.length
      ? await this.prisma.playerProfile.findMany({
          where: { id: { in: xi.map((x) => x.playerId) } },
          include: { user: { select: { name: true } } },
        })
      : [];
    const names = Object.fromEntries(profiles.map((p) => [p.id, p.user.name]));
    return {
      ...publicMatch(m),
      toss: m.tossWinnerId ? { winnerId: m.tossWinnerId, decision: m.tossDecision } : null,
      xiCount: xi.length,
      version: m.version,
      card,
      names,
    };
  }
}
