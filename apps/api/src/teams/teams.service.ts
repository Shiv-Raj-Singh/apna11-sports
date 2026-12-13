import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { PermissionService, assertPermission, hasPermission } from "../auth/permissions";
import { Errors } from "../common/domain-error";
import { assertTournamentPublished } from "../common/public-guard";

function config(t: { config: unknown }): { squadSize: number; playingSquadSize: number; squadLockDate?: string } {
  const c = (t.config ?? {}) as Record<string, unknown>;
  return {
    squadSize: typeof c.squadSize === "number" ? c.squadSize : 15, // OQ-TEAM-01 default
    playingSquadSize: typeof c.playingSquadSize === "number" ? c.playingSquadSize : 11,
    ...(typeof c.squadLockDate === "string" ? { squadLockDate: c.squadLockDate } : {}),
  };
}

@Injectable()
export class TeamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly perms: PermissionService,
    private readonly audit: AuditService,
  ) {}

  /** TEAM-001/002: creates a pending team; creator becomes owner. */
  async create(actorId: string, tournamentId: string, input: { name: string; code: string; village?: string }) {
    const t = await this.prisma.tournament.findUnique({ where: { id: tournamentId } });
    if (!t) throw Errors.notFound("tournament");
    const now = new Date();
    if ((t.teamRegOpenAt && now < t.teamRegOpenAt) || (t.teamRegCloseAt && now > t.teamRegCloseAt)) {
      throw Errors.validationFailed(["team registration window is closed"]);
    }
    const dup = await this.prisma.team.findFirst({ where: { tournamentId, name: input.name } });
    if (dup) throw Errors.validationFailed(["team name already taken in this tournament"]);
    const team = await this.prisma.team.create({
      data: {
        tournamentId,
        name: input.name,
        code: input.code,
        village: input.village ?? null,
        ownerId: actorId,
      },
    });
    await this.prisma.roleGrant.create({
      data: { userId: actorId, role: "teamOwner", scopeType: "team", scopeId: team.id },
    });
    await this.audit.record({ actorId, action: "team.registered", target: team.id, after: { name: team.name } });
    return team;
  }

  /** TEAM-002: organizer decision, audited. */
  async decide(actorId: string, teamId: string, approve: boolean, reason?: string) {
    const team = await this.prisma.team.findUnique({ where: { id: teamId } });
    if (!team) throw Errors.notFound("team");
    await assertPermission(this.perms, actorId, "registration:approve", "tournament", team.tournamentId);
    const out = await this.prisma.team.update({
      where: { id: teamId },
      data: { status: approve ? "approved" : "rejected" },
    });
    await this.audit.record({
      actorId,
      action: approve ? "team.approved" : "team.rejected",
      target: teamId,
      before: { status: team.status },
      after: { status: out.status, reason },
    });
    return out;
  }

  /** Actor must be team owner/captain for the team, or a tournament admin. */
  private async assertTeamManager(actorId: string, team: { id: string; tournamentId: string }) {
    const grants = await this.perms.grantsFor(actorId);
    const ok =
      grants.some((g) => g.role === "superAdmin" && g.scopeType === "global") ||
      hasPermission(grants, "team:manage", "team", team.id) ||
      hasPermission(grants, "team:manage", "tournament", team.tournamentId);
    if (!ok) throw Errors.forbidden();
  }

  private async assertSquadOpen(team: { tournamentId: string }) {
    const t = await this.prisma.tournament.findUnique({ where: { id: team.tournamentId } });
    if (!t) throw Errors.notFound("tournament");
    const { squadLockDate } = config(t);
    if (squadLockDate && new Date() > new Date(squadLockDate)) {
      throw Errors.validationFailed(["squad changes are locked for this tournament"]);
    }
    return t;
  }

  /** TEAM-004: add an approved registered player within squadSize. */
  async addToSquad(actorId: string, teamId: string, playerId: string, jerseyNo?: number, jerseyName?: string) {
    const team = await this.prisma.team.findUnique({ where: { id: teamId } });
    if (!team) throw Errors.notFound("team");
    if (team.status !== "approved") throw Errors.validationFailed(["team is not approved yet"]);
    await this.assertTeamManager(actorId, team);
    const t = await this.assertSquadOpen(team);

    const reg = await this.prisma.tournamentRegistration.findUnique({
      where: { tournamentId_playerId: { tournamentId: team.tournamentId, playerId } },
    });
    if (!reg || reg.status !== "approved") {
      throw Errors.validationFailed(["player must have an approved registration for this tournament"]);
    }
    // OQ-PLAYER-02: one squad per tournament per player
    const otherMemberships = await this.prisma.squadMember.findMany({
      where: { playerId, status: "active", teamId: { not: teamId } },
    });
    if (otherMemberships.length) {
      const otherTeams = await this.prisma.team.findMany({
        where: { id: { in: otherMemberships.map((m) => m.teamId) } },
      });
      if (otherTeams.some((o) => o.tournamentId === team.tournamentId)) {
        throw Errors.validationFailed(["player already belongs to another squad in this tournament"]);
      }
    }

    const count = await this.prisma.squadMember.count({ where: { teamId, status: "active" } });
    const { squadSize } = config(t);
    if (count >= squadSize) {
      throw Errors.validationFailed([`squad is full (${squadSize})`]);
    }

    const member = await this.prisma.squadMember.upsert({
      where: { teamId_playerId: { teamId, playerId } },
      create: { teamId, playerId, jerseyNo: jerseyNo ?? null, jerseyName: jerseyName ?? null },
      update: { status: "active", jerseyNo: jerseyNo ?? null, jerseyName: jerseyName ?? null },
    });
    await this.audit.record({ actorId, action: "squad.player_added", target: teamId, after: { playerId, jerseyNo } });
    return member;
  }

  async removeFromSquad(actorId: string, teamId: string, playerId: string) {
    const team = await this.prisma.team.findUnique({ where: { id: teamId } });
    if (!team) throw Errors.notFound("team");
    await this.assertTeamManager(actorId, team);
    await this.assertSquadOpen(team);
    const member = await this.prisma.squadMember.findUnique({
      where: { teamId_playerId: { teamId, playerId } },
    });
    if (!member || member.status !== "active") throw Errors.notFound("squad member");
    const out = await this.prisma.squadMember.update({
      where: { id: member.id },
      data: { status: "withdrawn" },
    });
    await this.audit.record({ actorId, action: "squad.player_removed", target: teamId, before: { playerId } });
    return out;
  }

  /**
   * TEAM-006/007: lock the playing XI for a match — exactly
   * playingSquadSize distinct squad members; captain must be in the XI.
   * Editable until the match's first delivery (MATCH-002); locked after.
   */
  async submitXi(actorId: string, matchId: string, teamId: string, playerIds: string[], captainId: string) {
    const match = await this.prisma.match.findUnique({ where: { id: matchId } });
    if (!match) throw Errors.notFound("match");
    const team = await this.prisma.team.findUnique({ where: { id: teamId } });
    if (!team) throw Errors.notFound("team");
    if (team.id !== match.teamAId && team.id !== match.teamBId) {
      throw Errors.validationFailed(["team is not part of this match"]);
    }
    const hasDeliveries = await this.prisma.delivery.findFirst({ where: { matchId } });
    if (hasDeliveries) {
      // late change = organizer override only (MATCH-002)
      await assertPermission(this.perms, actorId, "team:manage", "tournament", team.tournamentId);
    } else if (match.activeScorerId !== actorId) {
      // pre-match: captain/owner or tournament staff; the assigned scorer may
      // also lock the lineups — they are the person at the ground (TEAM-006)
      await this.assertTeamManager(actorId, team);
    }

    const t = await this.prisma.tournament.findUnique({ where: { id: team.tournamentId } });
    const { playingSquadSize } = config(t ?? { config: null });
    const distinct = new Set(playerIds);
    if (distinct.size !== playingSquadSize || playerIds.length !== playingSquadSize) {
      throw Errors.validationFailed([`playing XI must be exactly ${playingSquadSize} distinct players`]);
    }
    if (!distinct.has(captainId)) {
      throw Errors.validationFailed(["captain must be in the playing XI"]);
    }
    const squad = await this.prisma.squadMember.findMany({
      where: { teamId, status: "active", playerId: { in: [...distinct] } },
    });
    if (squad.length !== playingSquadSize) {
      throw Errors.validationFailed(["every XI player must be an active squad member"]);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.playingXi.deleteMany({ where: { matchId, teamId } });
      await tx.playingXi.createMany({
        data: [...distinct].map((playerId) => ({
          matchId,
          teamId,
          playerId,
          role: playerId === captainId ? "captain" : "player",
        })),
      });
      await tx.auditEvent.create({
        data: {
          actorId,
          action: "xi.locked",
          target: matchId,
          after: { teamId, captainId, players: [...distinct] },
        },
      });
    });
    return { matchId, teamId, size: playingSquadSize, captainId };
  }

  async listForTournament(tournamentId: string) {
    await assertTournamentPublished(this.prisma, tournamentId);
    return this.prisma.team.findMany({
      where: { tournamentId },
      select: { id: true, name: true, code: true, status: true, village: true, logoUrl: true },
      orderBy: { name: "asc" },
    });
  }

  async getPublic(teamId: string) {
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      include: {
        squadMembers: {
          where: { status: "active" },
          include: { player: { include: { user: { select: { name: true } } } } },
        },
      },
    });
    if (!team) throw Errors.notFound("team");
    return {
      id: team.id,
      name: team.name,
      code: team.code,
      village: team.village,
      logoUrl: team.logoUrl,
      status: team.status,
      squad: team.squadMembers.map((m) => ({
        playerId: m.playerId,
        name: m.player.user.name,
        jerseyNo: m.jerseyNo,
        jerseyName: m.jerseyName,
        category: m.player.category,
      })),
      squadMembers: team.squadMembers.map((m) => ({
        id: m.id,
        playerId: m.playerId,
        jerseyNo: m.jerseyNo,
        jerseyName: m.jerseyName,
        player: { user: { name: m.player.user.name } },
      })),
    };
  }
}
