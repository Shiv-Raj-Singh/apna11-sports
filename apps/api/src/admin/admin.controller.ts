import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from "class-validator";
import { AdminService } from "./admin.service";
import { JwtAuthGuard, requireUserId, type AuthedRequest } from "../auth/jwt-auth.guard";
import { SessionService } from "../auth/session.service";
import { AuditService } from "../audit/audit.service";
import { Errors } from "../common/domain-error";

class CreateUserDto {
  @IsString() @MaxLength(80) name!: string;
  @IsString() @Matches(/^\+?\d{10,15}$/) phone!: string;
  @IsEmail() @IsOptional() email?: string;
  @IsIn(["viewer", "player", "organizer", "scorer", "umpire"]) role!: string;
  @IsString() @MinLength(8) @MaxLength(100) @IsOptional() tempPassword?: string;
}

class UpdateUserDto {
  @IsString() @MaxLength(80) @IsOptional() name?: string;
  @IsEmail() @IsOptional() email?: string;
  @IsString() @Matches(/^\+?\d{10,15}$/) @IsOptional() phone?: string;
  @IsOptional() canCreateTournament?: boolean;
}

class StatusDto {
  @IsIn(["active", "suspended", "removed"]) status!: "active" | "suspended" | "removed";
}

class ResetPasswordDto {
  @IsString() @MinLength(8) @MaxLength(100) password!: string;
}

class RoleDto {
  @IsIn(["add", "remove"]) op!: "add" | "remove";
  @IsString() role!: string;
  @IsString() scopeType!: string;
  @IsString() scopeId!: string;
}

class DecideDto {
  @IsString() @MaxLength(200) @IsOptional() reason?: string;
}

/** ADMIN-001..007: superAdmin console — guarded at every route. */
@Controller("admin")
@UseGuards(JwtAuthGuard)
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  private async gate(req: AuthedRequest) {
    const id = requireUserId(req);
    await this.admin.assertSuperAdmin(id);
    return id;
  }

  @Get("users")
  async users(
    @Req() req: AuthedRequest,
    @Query("search") search?: string,
    @Query("status") status?: string,
    @Query("role") role?: string,
    @Query("page") page = "1",
  ) {
    await this.gate(req);
    const take = 25;
    const { rows, total } = await this.admin.listUsers({
      search,
      status,
      role,
      skip: (Math.max(1, Number(page) || 1) - 1) * take,
      take,
    });
    return { ok: true, data: { rows, total, page: Number(page) || 1, pageSize: take } };
  }

  @Get("users/:id")
  async user(@Req() req: AuthedRequest, @Param("id") id: string) {
    await this.gate(req);
    return { ok: true, data: await this.admin.getUser(id) };
  }

  @Post("users")
  async createUser(@Req() req: AuthedRequest, @Body() dto: CreateUserDto) {
    const adminId = await this.gate(req);
    const user = await this.admin.createUser(dto);
    await this.audit.record({ actorId: adminId, action: "admin.user_created", target: user.id, after: { role: dto.role } });
    return { ok: true, data: { id: user.id } };
  }

  @Patch("users/:id")
  async updateUser(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: UpdateUserDto) {
    const adminId = await this.gate(req);
    const before = await this.admin.getUser(id);
    const user = await this.admin.updateUser(id, dto);
    await this.audit.record({ actorId: adminId, action: "admin.user_updated", target: id, before, after: dto });
    return { ok: true, data: { id: user.id } };
  }

  /** ADMIN-003: suspend / reactivate / remove. Sessions killed on suspend+remove. */
  @Post("users/:id/status")
  @HttpCode(200)
  async setStatus(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: StatusDto) {
    const adminId = await this.gate(req);
    if (id === adminId) throw Errors.validationFailed(["cannot change your own status"]);
    const user = await this.admin.setStatus(id, dto.status);
    if (dto.status !== "active") await this.sessions.logoutAll(id);
    await this.audit.record({ actorId: adminId, action: `admin.user_${dto.status}`, target: id });
    return { ok: true, data: { id: user.id, status: user.status } };
  }

  /** ADMIN-004: set a temp password the admin relays verbally. */
  @Post("users/:id/password")
  @HttpCode(200)
  async resetPassword(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: ResetPasswordDto) {
    const adminId = await this.gate(req);
    await this.admin.resetPassword(id, dto.password);
    await this.sessions.logoutAll(id);
    await this.audit.record({ actorId: adminId, action: "admin.password_reset", target: id });
    return { ok: true };
  }

  /** ADMIN-005: role grant add/remove (scorer, organizer, admin, etc.). */
  @Post("users/:id/roles")
  @HttpCode(200)
  async setRole(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: RoleDto) {
    const adminId = await this.gate(req);
    await this.admin.setRole(id, dto.op, {
      role: dto.role,
      scopeType: dto.scopeType,
      scopeId: dto.scopeId,
    });
    await this.audit.record({ actorId: adminId, action: `admin.role_${dto.op}`, target: id, after: dto });
    return { ok: true };
  }

  /** ADMIN-006 + FEE-008.3: payment approval queue. */
  @Get("payments")
  async payments(@Req() req: AuthedRequest, @Query("status") status?: string) {
    await this.gate(req);
    return { ok: true, data: await this.admin.listPayments(status) };
  }

  @Post("payments/:id/approve")
  @HttpCode(200)
  async approve(@Req() req: AuthedRequest, @Param("id") id: string) {
    const adminId = await this.gate(req);
    await this.admin.decidePayment(id, adminId, "approved");
    await this.audit.record({ actorId: adminId, action: "admin.payment_approved", target: id });
    return { ok: true };
  }

  @Post("payments/:id/reject")
  @HttpCode(200)
  async reject(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: DecideDto) {
    const adminId = await this.gate(req);
    await this.admin.decidePayment(id, adminId, "rejected", dto.reason);
    await this.audit.record({ actorId: adminId, action: "admin.payment_rejected", target: id, after: dto });
    return { ok: true };
  }

  /** ANLY-002: visitor analytics. */
  @Get("visitors")
  async visitors(@Req() req: AuthedRequest, @Query("days") days = "30") {
    await this.gate(req);
    const d = Math.min(90, Math.max(1, Number(days) || 30));
    return { ok: true, data: await this.admin.visitors(d) };
  }
}
