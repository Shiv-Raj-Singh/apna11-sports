import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { PermissionService, assertPermission } from "../auth/permissions";
import { Errors } from "../common/domain-error";

export interface ProfileInput {
  village?: string;
  battingStyle?: string;
  bowlingStyle?: string;
  category?: string;
  bio?: string;
  dob?: string;
}

/** PLAYER-009 public whitelist — never phone/dob/auth fields. */
export function publicPlayer(p: {
  id: string; village: string | null; battingStyle: string | null;
  bowlingStyle: string | null; category: string | null; photoUrl: string | null;
  user: { name: string };
}) {
  return {
    id: p.id,
    name: p.user.name,
    village: p.village,
    battingStyle: p.battingStyle,
    bowlingStyle: p.bowlingStyle,
    category: p.category,
    photoUrl: p.photoUrl,
  };
}

@Injectable()
export class PlayersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly perms: PermissionService,
    private readonly audit: AuditService,
  ) {}

  /** PLAYER-001: one profile per user, upserted. */
  async saveProfile(userId: string, input: ProfileInput) {
    return this.prisma.playerProfile.upsert({
      where: { userId },
      create: {
        userId,
        village: input.village ?? null,
        battingStyle: input.battingStyle ?? null,
        bowlingStyle: input.bowlingStyle ?? null,
        category: input.category ?? null,
        bio: input.bio ?? null,
        dob: input.dob ? new Date(input.dob) : null,
      },
      update: {
        ...(input.village !== undefined ? { village: input.village } : {}),
        ...(input.battingStyle !== undefined ? { battingStyle: input.battingStyle } : {}),
        ...(input.bowlingStyle !== undefined ? { bowlingStyle: input.bowlingStyle } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.bio !== undefined ? { bio: input.bio } : {}),
        ...(input.dob !== undefined ? { dob: input.dob ? new Date(input.dob) : null } : {}),
      },
    });
  }

  /** PLAYER-003: register for an open tournament — pending, once. */
  async register(userId: string, tournamentId: string) {
    const profile = await this.prisma.playerProfile.findUnique({ where: { userId } });
    if (!profile) throw Errors.validationFailed(["complete your player profile first"]);
    const t = await this.prisma.tournament.findUnique({ where: { id: tournamentId } });
    if (!t) throw Errors.notFound("tournament");
    const now = new Date();
    if ((t.playerRegOpenAt && now < t.playerRegOpenAt) || (t.playerRegCloseAt && now > t.playerRegCloseAt)) {
      throw Errors.validationFailed(["player registration window is closed"]);
    }
    const existing = await this.prisma.tournamentRegistration.findUnique({
      where: { tournamentId_playerId: { tournamentId, playerId: profile.id } },
    });
    if (existing && existing.status !== "withdrawn") {
      throw Errors.validationFailed([`already registered (status: ${existing.status})`]);
    }
    const reg = existing
      ? await this.prisma.tournamentRegistration.update({
          where: { id: existing.id },
          data: { status: "pending", reason: null },
        })
      : await this.prisma.tournamentRegistration.create({
          data: { tournamentId, playerId: profile.id },
        });
    await this.audit.record({ actorId: userId, action: "registration.submitted", target: tournamentId });
    return reg;
  }

  async withdraw(userId: string, registrationId: string) {
    const reg = await this.prisma.tournamentRegistration.findUnique({
      where: { id: registrationId },
      include: { player: true },
    });
    if (!reg || reg.player.userId !== userId) throw Errors.notFound("registration");
    const out = await this.prisma.tournamentRegistration.update({
      where: { id: reg.id },
      data: { status: "withdrawn" },
    });
    await this.audit.record({ actorId: userId, action: "registration.withdrawn", target: reg.id });
    return out;
  }

  /** PLAYER-005: availability flag + note on own registration. */
  async setAvailability(userId: string, registrationId: string, availability: string, note?: string) {
    const reg = await this.prisma.tournamentRegistration.findUnique({
      where: { id: registrationId },
      include: { player: true },
    });
    if (!reg || reg.player.userId !== userId) throw Errors.notFound("registration");
    return this.prisma.tournamentRegistration.update({
      where: { id: reg.id },
      data: { availability, availabilityNote: note ?? null },
    });
  }

  /** Organizer approval queue. */
  async approvalQueue(actorId: string, tournamentId: string, status = "pending") {
    await assertPermission(this.perms, actorId, "registration:approve", "tournament", tournamentId);
    return this.prisma.tournamentRegistration.findMany({
      where: { tournamentId, status },
      include: { player: { include: { user: { select: { name: true } } } } },
      orderBy: { createdAt: "asc" },
    });
  }

  /** PLAYER-004: approve/reject with optional visible reason, audited. */
  async decide(actorId: string, registrationId: string, approve: boolean, reason?: string) {
    const reg = await this.prisma.tournamentRegistration.findUnique({ where: { id: registrationId } });
    if (!reg) throw Errors.notFound("registration");
    await assertPermission(this.perms, actorId, "registration:approve", "tournament", reg.tournamentId);
    const out = await this.prisma.tournamentRegistration.update({
      where: { id: reg.id },
      data: { status: approve ? "approved" : "rejected", reason: reason ?? null },
    });
    await this.audit.record({
      actorId,
      action: approve ? "registration.approved" : "registration.rejected",
      target: reg.id,
      before: { status: reg.status },
      after: { status: out.status, reason },
    });
    return out;
  }

  /** PLAYER-006: the player's timeline — registrations, squads, XI spots. */
  async history(userId: string) {
    const profile = await this.prisma.playerProfile.findUnique({ where: { userId } });
    if (!profile) return { registrations: [], squads: [], appearances: [] };
    const [registrations, squads, appearances] = await Promise.all([
      this.prisma.tournamentRegistration.findMany({
        where: { playerId: profile.id },
        include: { tournament: { select: { id: true, name: true, season: true } } },
      }),
      this.prisma.squadMember.findMany({
        where: { playerId: profile.id },
        include: { team: { select: { id: true, name: true, tournamentId: true } } },
      }),
      this.prisma.playingXi.findMany({
        where: { playerId: profile.id },
        select: { matchId: true, teamId: true, role: true },
      }),
    ]);
    return { registrations, squads, appearances };
  }

  /** PLAYER-009: public player view — whitelist serializer. */
  async publicView(playerId: string) {
    const p = await this.prisma.playerProfile.findUnique({
      where: { id: playerId },
      include: { user: { select: { name: true, status: true } } },
    });
    if (!p || p.user.status !== "active") throw Errors.notFound("player");
    return publicPlayer(p);
  }
}
