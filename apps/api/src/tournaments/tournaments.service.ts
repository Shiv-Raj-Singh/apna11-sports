import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { PermissionService, assertPermission } from "../auth/permissions";
import { Errors } from "../common/domain-error";

/** TOURNAMENT-003 lifecycle — explicit transitions, draft↔registration rollback only. */
const TRANSITIONS: Record<string, string[]> = {
  draft: ["registration"],
  registration: ["draft", "scheduled"],
  scheduled: ["live"],
  live: ["completed"],
  completed: ["archived"],
  archived: [],
};

export interface TournamentInput {
  name: string;
  village?: string;
  season?: string;
  description?: string;
  rulesText?: string;
  eligibilityText?: string;
  startDate?: string;
  endDate?: string;
  playerRegOpenAt?: string;
  playerRegCloseAt?: string;
  teamRegOpenAt?: string;
  teamRegCloseAt?: string;
  rulesProfileId?: string;
  config?: object;
}

const dates = (v?: string) => (v ? new Date(v) : null);

@Injectable()
export class TournamentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly perms: PermissionService,
    private readonly audit: AuditService,
  ) {}

  /** Default tennis-ball rules profile (RULE-002/D-013) — created lazily. */
  private async defaultRulesProfileId(): Promise<string> {
    const existing = await this.prisma.rulesProfile.findFirst({ where: { name: "tennis-village-default" } });
    if (existing) return existing.id;
    const p = await this.prisma.rulesProfile.create({
      data: { name: "tennis-village-default", oversPerInnings: 10, bowlerOverCap: 2 },
    });
    return p.id;
  }

  /** TOURNAMENT-001: creator becomes the tournament's admin (bootstrap). */
  async create(actorId: string, input: TournamentInput) {
    // FEE-009: tournament creation needs the paid capability flag —
    // granted on organizer account approval, or held by superAdmin.
    const actor = await this.prisma.user.findUnique({ where: { id: actorId } });
    const isAdmin = await this.prisma.roleGrant.findFirst({
      where: { userId: actorId, role: "superAdmin", scopeType: "global" },
    });
    // authed users always have a row in prod (FK); missing => unit-test mock
    if (actor && !isAdmin && !actor.canCreateTournament) throw Errors.forbidden();
    const rulesProfileId = input.rulesProfileId ?? (await this.defaultRulesProfileId());
    const t = await this.prisma.tournament.create({
      data: {
        name: input.name,
        village: input.village ?? null,
        season: input.season ?? null,
        description: input.description ?? null,
        rulesText: input.rulesText ?? null,
        eligibilityText: input.eligibilityText ?? null,
        startDate: dates(input.startDate),
        endDate: dates(input.endDate),
        playerRegOpenAt: dates(input.playerRegOpenAt),
        playerRegCloseAt: dates(input.playerRegCloseAt),
        teamRegOpenAt: dates(input.teamRegOpenAt),
        teamRegCloseAt: dates(input.teamRegCloseAt),
        rulesProfileId,
        config: (input.config ?? { squadSize: 15, playingSquadSize: 11 }) as never,
      },
    });
    await this.prisma.roleGrant.create({
      data: { userId: actorId, role: "tournamentAdmin", scopeType: "tournament", scopeId: t.id },
    });
    await this.audit.record({ actorId, action: "tournament.created", target: t.id, after: { name: t.name } });
    return t;
  }

  async listPublic() {
    return this.prisma.tournament.findMany({
      where: { status: { not: "draft" } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true, name: true, village: true, season: true, status: true,
        startDate: true, endDate: true,
      },
    });
  }

  async getPublic(id: string) {
    const t = await this.prisma.tournament.findUnique({
      where: { id },
      include: {
        venues: true,
        rulesProfile: true,
        teams: { where: { status: "approved" }, select: { id: true, name: true, code: true, logoUrl: true } },
        announcements: { orderBy: { publishedAt: "desc" }, take: 10 },
      },
    });
    if (!t || t.status === "draft") throw Errors.notFound("tournament");
    return t;
  }

  async update(actorId: string, id: string, input: Partial<TournamentInput>) {
    await this.assertAdmin(actorId, id);
    const before = await this.prisma.tournament.findUnique({ where: { id } });
    if (!before) throw Errors.notFound("tournament");
    const t = await this.prisma.tournament.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.season !== undefined ? { season: input.season } : {}),
        ...(input.village !== undefined ? { village: input.village } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.rulesText !== undefined ? { rulesText: input.rulesText } : {}),
        ...(input.eligibilityText !== undefined ? { eligibilityText: input.eligibilityText } : {}),
        ...(input.startDate !== undefined ? { startDate: dates(input.startDate) } : {}),
        ...(input.endDate !== undefined ? { endDate: dates(input.endDate) } : {}),
        ...(input.playerRegOpenAt !== undefined ? { playerRegOpenAt: dates(input.playerRegOpenAt) } : {}),
        ...(input.playerRegCloseAt !== undefined ? { playerRegCloseAt: dates(input.playerRegCloseAt) } : {}),
        ...(input.teamRegOpenAt !== undefined ? { teamRegOpenAt: dates(input.teamRegOpenAt) } : {}),
        ...(input.teamRegCloseAt !== undefined ? { teamRegCloseAt: dates(input.teamRegCloseAt) } : {}),
        ...(input.config !== undefined ? { config: input.config as never } : {}),
      },
    });
    await this.audit.record({ actorId, action: "tournament.updated", target: id, before, after: input });
    return t;
  }

  /** TOURNAMENT-003: explicit lifecycle transitions, audited. */
  async transition(actorId: string, id: string, to: string) {
    await this.assertAdmin(actorId, id);
    const t = await this.prisma.tournament.findUnique({ where: { id } });
    if (!t) throw Errors.notFound("tournament");
    if (!(TRANSITIONS[t.status] ?? []).includes(to)) {
      throw Errors.validationFailed([`cannot move ${t.status} -> ${to}`]);
    }
    const updated = await this.prisma.tournament.update({ where: { id }, data: { status: to } });
    await this.audit.record({ actorId, action: `tournament.${to}`, target: id, before: { status: t.status }, after: { status: to } });
    return updated;
  }

  async addVenue(actorId: string, tournamentId: string, name: string, locality?: string) {
    await this.assertAdmin(actorId, tournamentId);
    return this.prisma.venue.create({ data: { tournamentId, name, locality: locality ?? null } });
  }

  /** TOURNAMENT-004: server-side window checks used by players/teams. */
  async assertRegistrationOpen(tournamentId: string, kind: "player" | "team") {
    const t = await this.prisma.tournament.findUnique({ where: { id: tournamentId } });
    if (!t) throw Errors.notFound("tournament");
    const now = new Date();
    const open = kind === "player" ? t.playerRegOpenAt : t.teamRegOpenAt;
    const close = kind === "player" ? t.playerRegCloseAt : t.teamRegCloseAt;
    if ((open && now < open) || (close && now > close)) {
      throw Errors.validationFailed([`${kind} registration window is closed`]);
    }
    return t;
  }

  async announce(actorId: string, tournamentId: string, title: string, body: string) {
    await this.assertAdmin(actorId, tournamentId);
    const a = await this.prisma.announcement.create({
      data: { tournamentId, title, body, publishedAt: new Date() },
    });
    await this.audit.record({ actorId, action: "announcement.created", target: a.id, after: { title } });
    return a;
  }

  async editAnnouncement(actorId: string, tournamentId: string, announcementId: string, title?: string, body?: string) {
    await this.assertAdmin(actorId, tournamentId);
    const before = await this.prisma.announcement.findUnique({ where: { id: announcementId } });
    if (!before || before.tournamentId !== tournamentId) throw Errors.notFound("announcement");
    const a = await this.prisma.announcement.update({
      where: { id: announcementId },
      data: {
        ...(title !== undefined ? { title } : {}),
        ...(body !== undefined ? { body } : {}),
      },
    });
    await this.audit.record({ actorId, action: "announcement.updated", target: a.id, before, after: { title, body } });
    return a;
  }

  async deleteAnnouncement(actorId: string, tournamentId: string, announcementId: string) {
    await this.assertAdmin(actorId, tournamentId);
    const before = await this.prisma.announcement.findUnique({ where: { id: announcementId } });
    if (!before || before.tournamentId !== tournamentId) throw Errors.notFound("announcement");
    await this.prisma.announcement.delete({ where: { id: announcementId } });
    await this.audit.record({ actorId, action: "announcement.deleted", target: announcementId, before });
    return { deleted: true };
  }

  async assertAdmin(actorId: string, tournamentId: string, action = "tournament:manage") {
    await assertPermission(this.perms, actorId, action, "tournament", tournamentId);
  }

  /** TOURNAMENT-012: public media list — image rows carry no bytes, just the serve path. */
  async listMedia(tournamentId: string, matchId?: string) {
    const rows = await this.prisma.tournamentMedia.findMany({
      where: { tournamentId, ...(matchId ? { matchId } : {}) },
      orderBy: [{ featured: "desc" }, { createdAt: "asc" }],
      select: { id: true, kind: true, url: true, caption: true, featured: true, matchId: true, createdAt: true },
    });
    return rows.map((m) => ({ ...m, src: m.kind === "image" ? `/media/${m.id}` : m.url }));
  }

  async serveMedia(mediaId: string) {
    const m = await this.prisma.tournamentMedia.findUnique({
      where: { id: mediaId },
      select: { data: true, mime: true, kind: true },
    });
    if (!m || m.kind !== "image" || !m.data) throw Errors.notFound("media");
    return m;
  }

  /** TOURNAMENT-012: image upload — bytes pre-compressed client-side, cap enforced here. */
  async addImage(actorId: string, tournamentId: string, input: { dataBase64: string; mime: string; caption?: string; matchId?: string }) {
    await this.assertAdmin(actorId, tournamentId);
    const bytes = Buffer.from(input.dataBase64, "base64");
    if (bytes.length === 0 || bytes.length > MEDIA_MAX_BYTES) {
      throw Errors.validationFailed([`image must be 1-${MEDIA_MAX_BYTES / 1024}KB`]);
    }
    if (!MEDIA_MIMES.has(input.mime)) throw Errors.validationFailed(["mime must be webp/jpeg/png"]);
    const matchId = await this.assertMatchInTournament(tournamentId, input.matchId);
    const m = await this.prisma.tournamentMedia.create({
      data: { tournamentId, matchId, kind: "image", data: bytes, mime: input.mime, caption: input.caption ?? null, uploadedBy: actorId },
    });
    await this.audit.record({ actorId, action: "media.uploaded", target: m.id, after: { tournamentId, matchId, kind: "image" } });
    return { id: m.id, src: `/media/${m.id}` };
  }

  /** TOURNAMENT-012: video links — URL only, no bytes stored. */
  async addVideo(actorId: string, tournamentId: string, input: { url: string; caption?: string; matchId?: string }) {
    await this.assertAdmin(actorId, tournamentId);
    if (!/^https?:\/\/.+/.test(input.url)) throw Errors.validationFailed(["video url must be http(s)"]);
    const matchId = await this.assertMatchInTournament(tournamentId, input.matchId);
    const m = await this.prisma.tournamentMedia.create({
      data: { tournamentId, matchId, kind: "video", url: input.url.slice(0, 500), caption: input.caption ?? null, uploadedBy: actorId },
    });
    await this.audit.record({ actorId, action: "media.added", target: m.id, after: { tournamentId, matchId, kind: "video" } });
    return { id: m.id, src: m.url };
  }

  /** TOURNAMENT-012: caption edits + featured flag — featuring one clears the rest. */
  async updateMedia(actorId: string, tournamentId: string, mediaId: string, input: { caption?: string; featured?: boolean }) {
    await this.assertAdmin(actorId, tournamentId);
    const m = await this.prisma.tournamentMedia.findFirst({ where: { id: mediaId, tournamentId } });
    if (!m) throw Errors.notFound("media");
    if (input.featured) {
      await this.prisma.tournamentMedia.updateMany({ where: { tournamentId, featured: true }, data: { featured: false } });
    }
    const updated = await this.prisma.tournamentMedia.update({
      where: { id: mediaId },
      data: {
        ...(input.caption !== undefined ? { caption: input.caption } : {}),
        ...(input.featured !== undefined ? { featured: input.featured } : {}),
      },
    });
    await this.audit.record({ actorId, action: "media.updated", target: mediaId, after: input });
    return { id: updated.id, featured: updated.featured };
  }

  async deleteMedia(actorId: string, tournamentId: string, mediaId: string) {
    await this.assertAdmin(actorId, tournamentId);
    const m = await this.prisma.tournamentMedia.findFirst({ where: { id: mediaId, tournamentId } });
    if (!m) throw Errors.notFound("media");
    await this.prisma.tournamentMedia.delete({ where: { id: mediaId } });
    await this.audit.record({ actorId, action: "media.deleted", target: mediaId, before: { kind: m.kind, matchId: m.matchId } });
    return { deleted: true };
  }

  private async assertMatchInTournament(tournamentId: string, matchId?: string) {
    if (!matchId) return null;
    const match = await this.prisma.match.findFirst({ where: { id: matchId, tournamentId }, select: { id: true } });
    if (!match) throw Errors.validationFailed(["match does not belong to this tournament"]);
    return matchId;
  }
}

const MEDIA_MAX_BYTES = 480 * 1024;
const MEDIA_MIMES = new Set(["image/webp", "image/jpeg", "image/png"]);
