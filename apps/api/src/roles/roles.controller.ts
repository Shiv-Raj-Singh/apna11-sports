import { Body, Controller, Delete, Param, Post, Req, UseGuards } from "@nestjs/common";
import { IsIn, IsNotEmpty, IsString } from "class-validator";
import { JwtAuthGuard, requireUserId, type AuthedRequest } from "../auth/jwt-auth.guard";
import { PermissionsGuard } from "../auth/permissions.guard";
import { hasPermission, PermissionService, type Role } from "../auth/permissions";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { Errors } from "../common/domain-error";

class GrantDto {
  @IsString() @IsNotEmpty() userId!: string;
  @IsIn(["tournamentAdmin","organizer","teamOwner","captain","scorer","umpire","player"])
  role!: Role;
  @IsIn(["global","tournament","team","match","self"]) scopeType!: string;
  @IsString() @IsNotEmpty() scopeId!: string;
}

/** AUTH-009: role assignment — all grants/revokes audited (AUTH-015). */
@Controller("roles")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class RolesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly perms: PermissionService,
    private readonly audit: AuditService,
  ) {}

  @Post("grant")
  async grant(@Req() req: AuthedRequest, @Body() dto: GrantDto) {
    const grants = await this.perms.grantsFor(requireUserId(req));
    const allowed =
      dto.scopeType === "global"
        ? hasPermission(grants, "*", "global", "global") || grants.some((g) => g.role === "superAdmin" && g.scopeType === "global")
        : hasPermission(grants, "role:grant:tournament", dto.scopeType as never, dto.scopeId) ||
          grants.some((g) => g.role === "superAdmin" && g.scopeType === "global");
    if (!allowed) throw Errors.forbidden();
    if (dto.role === "superAdmin") throw Errors.forbidden(); // superAdmin only via direct admin action

    const grant = await this.prisma.roleGrant.create({
      data: { userId: dto.userId, role: dto.role, scopeType: dto.scopeType, scopeId: dto.scopeId },
    });
    await this.audit.record({
      actorId: requireUserId(req), action: "role.granted", target: dto.userId, after: grant,
    });
    return { ok: true, data: grant };
  }

  @Delete(":id")
  async revoke(@Req() req: AuthedRequest, @Param("id") id: string) {
    const grant = await this.prisma.roleGrant.findUnique({ where: { id } });
    if (!grant) throw Errors.notFound("role grant");
    const grants = await this.perms.grantsFor(requireUserId(req));
    const isSelf = grant.userId === requireUserId(req);
    const allowed =
      isSelf ||
      grants.some((g) => g.role === "superAdmin" && g.scopeType === "global") ||
      hasPermission(grants, "role:grant:tournament", grant.scopeType as never, grant.scopeId);
    if (!allowed) throw Errors.forbidden();
    await this.prisma.roleGrant.delete({ where: { id } });
    await this.audit.record({ actorId: requireUserId(req), action: "role.revoked", target: grant.userId, before: grant });
    return { ok: true };
  }
}
