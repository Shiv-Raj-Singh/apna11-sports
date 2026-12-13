import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, Req, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { IsIn, IsOptional, IsString, Matches, MaxLength } from "class-validator";
import { JwtAuthGuard, requireUserId, type AuthedRequest } from "../auth/jwt-auth.guard";
import { SessionService } from "../auth/session.service";
import { assertPermission, PermissionService } from "../auth/permissions";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { Errors } from "../common/domain-error";

class UpdateProfileDto {
  @IsString() @MaxLength(80) @IsOptional() name?: string;
  @IsString() @MaxLength(80) @IsOptional() village?: string;
  @IsString() @MaxLength(40) @IsOptional() battingStyle?: string;
  @IsString() @MaxLength(40) @IsOptional() bowlingStyle?: string;
  @IsIn(["batsman", "bowler", "allrounder", "keeper"]) @IsOptional()
  category?: string;
}

/** PLAYER-011: DB-stored avatar — client pre-compresses to webp <=150KB. */
class UploadAvatarDto {
  @IsString() @Matches(/^[A-Za-z0-9+/=]+$/) dataBase64!: string;
  @IsIn(["image/webp", "image/jpeg", "image/png"]) mime!: string;
}

const AVATAR_MAX_BYTES = 200 * 1024; // hard ceiling (spec cap is 150KB after compression)

/** AUTH-005/007/017: own profile, sessions, deactivation. */
@Controller("users")
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    private readonly perms: PermissionService,
  ) {}

  /**
   * AUTH-014 support: name search for the scorer-assignment picker. Caller
   * must hold scorer:assign on the tournament — the same permission the
   * assignment itself requires. Phone is masked (PII minimization).
   */
  @Get("lookup")
  async lookup(
    @Req() req: AuthedRequest,
    @Query("tournamentId") tournamentId: string,
    @Query("q") q?: string,
  ) {
    if (!tournamentId) throw Errors.validationFailed(["tournamentId is required"]);
    await assertPermission(this.perms, requireUserId(req), "scorer:assign", "tournament", tournamentId);
    const users = await this.prisma.user.findMany({
      where: {
        status: "active",
        ...(q ? { name: { contains: q, mode: "insensitive" } } : {}),
      },
      take: 10,
      orderBy: { name: "asc" },
      select: { id: true, name: true, phone: true },
    });
    return {
      ok: true,
      data: users.map((u) => ({
        id: u.id,
        name: u.name,
        phone: u.phone.length > 6 ? `${u.phone.slice(0, 3)}•••••${u.phone.slice(-4)}` : "•••",
      })),
    };
  }

  @Get("me")
  async me(@Req() req: AuthedRequest) {
    const user = await this.prisma.user.findUnique({
      where: { id: requireUserId(req) },
      include: { playerProfile: true, roleGrants: true },
    });
    if (!user) throw Errors.notFound("user");
    return {
      ok: true,
      data: {
        id: user.id,
        name: user.name,
        email: user.email,
        status: user.status,
        mustChangePassword: user.mustChangePassword,
        canCreateTournament: user.canCreateTournament,
        hasAvatar: !!user.avatarData,
        profile: user.playerProfile,
        roles: user.roleGrants.map((g) => ({ role: g.role, scopeType: g.scopeType, scopeId: g.scopeId })),
        profileComplete: user.name !== "",
      },
    };
  }

  @Patch("me")
  async updateMe(@Req() req: AuthedRequest, @Body() dto: UpdateProfileDto) {
    const before = await this.prisma.user.findUnique({ where: { id: requireUserId(req) } });
    if (!before) throw Errors.notFound("user");
    const user = await this.prisma.user.update({
      where: { id: requireUserId(req) },
      data: { ...(dto.name !== undefined ? { name: dto.name } : {}) },
    });
    if (dto.village !== undefined || dto.battingStyle !== undefined || dto.bowlingStyle !== undefined) {
      const userId = requireUserId(req);
      await this.prisma.playerProfile.upsert({
        where: { userId },
        create: {
          userId,
          village: dto.village ?? null,
          battingStyle: dto.battingStyle ?? null,
          bowlingStyle: dto.bowlingStyle ?? null,
        },
        update: {
          ...(dto.village !== undefined ? { village: dto.village } : {}),
          ...(dto.battingStyle !== undefined ? { battingStyle: dto.battingStyle } : {}),
          ...(dto.bowlingStyle !== undefined ? { bowlingStyle: dto.bowlingStyle } : {}),
          ...(dto.category !== undefined ? { category: dto.category } : {}),
        },
      });
    }
    await this.audit.record({ actorId: requireUserId(req), action: "user.profile_updated", target: requireUserId(req), before, after: dto });
    return { ok: true, data: { id: user.id, name: user.name } };
  }

  @Get("me/sessions")
  async mySessions(@Req() req: AuthedRequest) {
    const rows = await this.prisma.session.findMany({
      where: { userId: requireUserId(req), revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, createdAt: true, expiresAt: true },
      orderBy: { createdAt: "desc" },
    });
    return { ok: true, data: rows };
  }

  @Delete("me/sessions/:id")
  async revokeSession(@Req() req: AuthedRequest, @Param("id") id: string) {
    const s = await this.prisma.session.findUnique({ where: { id } });
    if (!s || s.userId !== requireUserId(req)) throw Errors.notFound("session");
    await this.sessions.logout(id);
    return { ok: true };
  }

  /** AUTH-007: self-deactivation — sessions revoked, records retained. */
  /** PLAYER-011.1: upload own avatar — bytea store, size-capped. */
  @Post("me/avatar")
  @HttpCode(200)
  async uploadAvatar(@Req() req: AuthedRequest, @Body() dto: UploadAvatarDto) {
    const bytes = Buffer.from(dto.dataBase64, "base64");
    if (bytes.length === 0 || bytes.length > AVATAR_MAX_BYTES) {
      throw Errors.validationFailed(["avatar must be 1-200KB"]);
    }
    await this.prisma.user.update({
      where: { id: requireUserId(req) },
      data: { avatarData: bytes, avatarMime: dto.mime },
    });
    return { ok: true };
  }

  /** PLAYER-011.2: remove upload — profile falls back to role default. */
  @Delete("me/avatar")
  async deleteAvatar(@Req() req: AuthedRequest) {
    await this.prisma.user.update({
      where: { id: requireUserId(req) },
      data: { avatarData: null, avatarMime: null },
    });
    return { ok: true };
  }

  @Post("me/deactivate")
  @HttpCode(200)
  async deactivate(@Req() req: AuthedRequest) {
    await this.prisma.user.update({ where: { id: requireUserId(req) }, data: { status: "deactivated" } });
    await this.sessions.logoutAll(requireUserId(req));
    await this.audit.record({ actorId: requireUserId(req), action: "user.deactivated", target: requireUserId(req) });
    return { ok: true };
  }
}
