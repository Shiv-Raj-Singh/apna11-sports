import { forwardRef, Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { PermissionService, assertPermission } from "../auth/permissions";
import { AuditService } from "../audit/audit.service";
import { Errors } from "../common/domain-error";
import { assertTournamentPublished } from "../common/public-guard";
import { ScoringService } from "../matches/scoring.service";
import {
  detectConflicts, hybrid, knockoutBracket, roundRobin, schedule,
  type Conflict, type GeneratedFixture, type SlotRef,
} from "./generator";

export interface GenerateInput {
  format: "round_robin" | "knockout" | "hybrid";
  playoffTeams?: number; // hybrid only
  startDate?: string;
  matchesPerDay?: number;
  venueIds?: string[];
  matchDurationMinutes?: number;
}


@Injectable()
export class FixturesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly perms: PermissionService,
    private readonly audit: AuditService,
    @Inject(forwardRef(() => ScoringService))
    private readonly scoring?: ScoringService,
  ) {}

  private async assertAdmin(actorId: string, tournamentId: string) {
    await assertPermission(this.perms, actorId, "tournament:manage", "tournament", tournamentId);
  }

  /**
   * FIXTURE-002: generate draft fixtures from APPROVED teams.
   * Replaces any existing unpublished (draft) fixtures for the tournament.
   */
  async generate(actorId: string, tournamentId: string, input: GenerateInput) {
    await this.assertAdmin(actorId, tournamentId);
    const t = await this.prisma.tournament.findUnique({ where: { id: tournamentId } });
    if (!t) throw Errors.notFound("tournament");
    const teams = await this.prisma.team.findMany({
      where: { tournamentId, status: "approved" },
      orderBy: { createdAt: "asc" },
    });
    if (teams.length < 2) throw Errors.validationFailed(["at least 2 approved teams are required"]);

    let fixtures: GeneratedFixture[];
    if (input.format === "round_robin") fixtures = roundRobin(teams.map((x) => x.id));
    else if (input.format === "knockout") fixtures = knockoutBracket(teams.map((x) => x.id));
    else fixtures = hybrid(teams.map((x) => x.id), input.playoffTeams ?? Math.min(4, teams.length));

    const duration = input.matchDurationMinutes ?? 90;
    const scheduled = input.startDate
      ? schedule(fixtures, {
          startDate: new Date(input.startDate),
          matchesPerDay: input.matchesPerDay ?? 4,
          venueIds: input.venueIds ?? [],
          matchDurationMinutes: duration,
        })
      : fixtures.map((f) => ({ ...f, venueId: null, startsAt: null }));

    // Drafts that already carry progress (XI/toss/deliveries) can't be
    // silently replaced — the FK on playing_xi/deliveries would fail anyway.
    const drafts = await this.prisma.match.findMany({ where: { tournamentId, publishedAt: null } });
    const blocked: string[] = [];
    for (const d of drafts) {
      const [xi, del, ev, res] = await Promise.all([
        this.prisma.playingXi.findFirst({ where: { matchId: d.id } }),
        this.prisma.delivery.findFirst({ where: { matchId: d.id } }),
        this.prisma.matchEvent.findFirst({ where: { matchId: d.id } }),
        this.prisma.matchResult.findUnique({ where: { matchId: d.id } }),
      ]);
      if (xi || del || ev || res) blocked.push(d.id);
    }
    if (blocked.length > 0) {
      throw Errors.validationFailed([
        `${blocked.length} unpublished fixture(s) already have match progress (XI/toss/deliveries) — publish them or remove progress before regenerating`,
        ...blocked,
      ]);
    }

    const created = await this.prisma.$transaction(async (tx) => {
      await tx.match.deleteMany({ where: { tournamentId, publishedAt: null } });
      const out = [];
      for (const f of scheduled) {
        const m = await tx.match.create({
          data: {
            tournamentId,
            stage: f.stage,
            round: f.round,
            stageLabel: f.stageLabel,
            teamAId: f.a.kind === "team" ? f.a.teamId : null,
            teamBId: f.b.kind === "team" ? f.b.teamId : null,
            teamASource: f.a.kind === "team" ? null : refToSource(f.a),
            teamBSource: f.b.kind === "team" ? null : refToSource(f.b),
            venueId: f.venueId,
            startsAt: f.startsAt,
            rulesProfileId: t.rulesProfileId,
          },
        });
        out.push(m);
      }
      return out;
    });

    // Resolve winner/loser index refs into real match ids
    await this.resolveSourceRefs(created);
    const fresh = await this.prisma.match.findMany({
      where: { id: { in: created.map((m) => m.id) } },
    });
    const conflicts = this.conflictsFor(tournamentId, fresh, duration);
    await this.audit.record({
      actorId,
      action: "fixtures.generated",
      target: tournamentId,
      after: { format: input.format, matches: created.length },
    });
    return { fixtures: fresh, conflicts: await conflicts };
  }

  private async resolveSourceRefs(created: { id: string; teamASource: string | null; teamBSource: string | null }[]) {
    for (const m of created) {
      const a = m.teamASource ? resolveIndex(m.teamASource, created) : null;
      const b = m.teamBSource ? resolveIndex(m.teamBSource, created) : null;
      if ((a && a !== m.teamASource) || (b && b !== m.teamBSource)) {
        await this.prisma.match.update({
          where: { id: m.id },
          data: { ...(a ? { teamASource: a } : {}), ...(b ? { teamBSource: b } : {}) },
        });
      }
    }
  }

  /** FIXTURE-002: drafts become visible once published. */
  async publish(actorId: string, tournamentId: string) {
    await this.assertAdmin(actorId, tournamentId);
    const now = new Date();
    const res = await this.prisma.match.updateMany({
      where: { tournamentId, publishedAt: null },
      data: { publishedAt: now },
    });
    await this.audit.record({ actorId, action: "fixtures.published", target: tournamentId, after: res });
    return res;
  }

  /** FIXTURE-003/005: edit an unstarted fixture; reschedule with reason. Audited. */
  async editFixture(
    actorId: string,
    matchId: string,
    input: { teamAId?: string; teamBId?: string; venueId?: string | null; startsAt?: string | null; reason?: string },
  ) {
    const m = await this.prisma.match.findUnique({ where: { id: matchId } });
    if (!m) throw Errors.notFound("match");
    await this.assertAdmin(actorId, m.tournamentId);
    const started = await this.prisma.delivery.findFirst({ where: { matchId } });
    if (started) throw Errors.validationFailed(["match has deliveries — fixture is locked"]);
    if (m.status === "completed" || m.status === "resultApproved") {
      throw Errors.validationFailed(["completed matches cannot be edited"]);
    }
    const before = m;
    const updated = await this.prisma.match.update({
      where: { id: matchId },
      data: {
        ...(input.teamAId !== undefined ? { teamAId: input.teamAId, teamASource: null } : {}),
        ...(input.teamBId !== undefined ? { teamBId: input.teamBId, teamBSource: null } : {}),
        ...(input.venueId !== undefined ? { venueId: input.venueId } : {}),
        ...(input.startsAt !== undefined ? { startsAt: input.startsAt ? new Date(input.startsAt) : null } : {}),
      },
    });
    const seq = await this.nextEventSeq(matchId);
    await this.prisma.matchEvent.create({
      data: { matchId, seq, type: "reschedule", payload: { before: pick(before), after: pick(updated), reason: input.reason ?? null } },
    });
    await this.audit.record({ actorId, action: "fixture.edited", target: matchId, before: pick(before), after: { ...pick(updated), reason: input.reason ?? null } });
    return updated;
  }

  private async nextEventSeq(matchId: string): Promise<number> {
    const last = await this.prisma.matchEvent.findFirst({ where: { matchId }, orderBy: { seq: "desc" } });
    return (last?.seq ?? 0) + 1;
  }

  /** FIXTURE-006 — conflict warnings for current tournament fixtures. */
  async conflictsFor(tournamentId: string, matches?: ScheduledLike[], duration = 90): Promise<Conflict[]> {
    const ms = matches ?? (await this.prisma.match.findMany({ where: { tournamentId } }));
    return detectConflicts(
      ms.map((m) => ({ id: m.id, teamAId: m.teamAId, teamBId: m.teamBId, venueId: m.venueId, startsAt: m.startsAt })),
      { matchDurationMinutes: duration },
    );
  }

  /**
   * FIXTURE-007: after a result is approved, propagate winner/loser
   * into any bracket slots that reference this match (W:<id> / L:<id>).
   */
  async propagateResult(matchId: string, winnerId: string | null, loserId: string | null) {
    const dependents = await this.prisma.match.findMany({
      where: {
        OR: [{ teamASource: { in: [`W:${matchId}`, `L:${matchId}`] } }, { teamBSource: { in: [`W:${matchId}`, `L:${matchId}`] } }],
      },
    });
    for (const d of dependents) {
      await this.prisma.match.update({
        where: { id: d.id },
        data: {
          ...(d.teamASource === `W:${matchId}` ? { teamAId: winnerId } : {}),
          ...(d.teamASource === `L:${matchId}` ? { teamAId: loserId } : {}),
          ...(d.teamBSource === `W:${matchId}` ? { teamBId: winnerId } : {}),
          ...(d.teamBSource === `L:${matchId}` ? { teamBId: loserId } : {}),
        },
      });
    }
    return dependents.length;
  }

  /** Public fixture list — only published fixtures, with team names. Live rows carry a card so list views can show the scoreline. */
  async listPublic(tournamentId: string) {
    await assertTournamentPublished(this.prisma, tournamentId);
    const matches = await this.prisma.match.findMany({
      where: { tournamentId, publishedAt: { not: null } },
      orderBy: [{ startsAt: "asc" }, { round: "asc" }],
      include: { teamA: true, teamB: true, venue: true, result: true, rulesProfile: true },
    });
    return Promise.all(matches.map(async (m) => {
      const pub = publicMatch(m);
      if (!this.scoring || (m.status !== "live" && m.status !== "inningsBreak")) return pub;
      try {
        return { ...pub, card: await this.scoring.publicCard(m) };
      } catch {
        return pub;
      }
    }));
  }

  /** Organizer view — includes unpublished fixtures (pre-publish preview). */
  async listForManage(actorId: string, tournamentId: string) {
    await assertPermission(this.perms, actorId, "fixture:update", "tournament", tournamentId);
    const matches = await this.prisma.match.findMany({
      where: { tournamentId },
      orderBy: [{ startsAt: "asc" }, { round: "asc" }],
      include: { teamA: true, teamB: true, venue: true, result: true, rulesProfile: true },
    });
    return matches.map(publicMatch);
  }
}

function refToSource(s: SlotRef): string {
  if (s.kind === "winner") return `W:#${s.matchIndex}`;
  if (s.kind === "loser") return `L:#${s.matchIndex}`;
  if (s.kind === "seed") return `seed:${s.rank}`;
  return s.teamId;
}

function resolveIndex(source: string, created: { id: string }[]): string {
  const m = source.match(/^([WL]):#(\d+)$/);
  return m ? `${m[1]}:${created[Number(m[2])]!.id}` : source;
}

interface ScheduledLike {
  id: string;
  teamAId: string | null;
  teamBId: string | null;
  venueId: string | null;
  startsAt: Date | null;
}

function pick(m: { teamAId: string | null; teamBId: string | null; venueId: string | null; startsAt: Date | null }) {
  return { teamAId: m.teamAId, teamBId: m.teamBId, venueId: m.venueId, startsAt: m.startsAt };
}

export function publicMatch(m: {
  id: string; tournamentId: string; stage: string; round: number | null; stageLabel: string | null;
  startsAt: Date | null; status: string; publishedAt: Date | null; teamASource: string | null; teamBSource: string | null;
  teamA: { id: string; name: string; code: string } | null;
  teamB: { id: string; name: string; code: string } | null;
  venue: { id: string; name: string; locality: string | null } | null;
  result: { winnerId: string | null; margin: string | null; status: string; playerOfMatchId?: string | null } | null;
}) {
  const teamView = (t: { id: string; name: string; code: string } | null, source: string | null) =>
    t ? { id: t.id, name: t.name, code: t.code } : { tbd: true, source };
  return {
    id: m.id,
    tournamentId: m.tournamentId,
    stage: m.stage,
    round: m.round,
    stageLabel: m.stageLabel,
    startsAt: m.startsAt,
    status: m.status,
    published: m.publishedAt != null,
    teamA: teamView(m.teamA, m.teamASource),
    teamB: teamView(m.teamB, m.teamBSource),
    venue: m.venue ? { id: m.venue.id, name: m.venue.name, locality: m.venue.locality } : null,
    result: m.result
      ? { winnerId: m.result.winnerId, margin: m.result.margin, status: m.result.status, playerOfMatchId: m.result.playerOfMatchId ?? null }
      : null,
  };
}
