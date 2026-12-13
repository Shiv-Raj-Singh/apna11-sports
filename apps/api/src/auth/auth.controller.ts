import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { IsNotEmpty, IsString, Matches } from "class-validator";
import { OtpService } from "./otp.service";
import { SessionService } from "./session.service";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { JwtAuthGuard, type AuthedRequest } from "./jwt-auth.guard";
import { RequirePermission } from "./permissions.guard";
import { PermissionsGuard } from "./permissions.guard";
import { Errors } from "../common/domain-error";

class RequestOtpDto {
  @IsString()
  @Matches(/^\+?\d{10,15}$/, { message: "phone must be E.164-ish digits" })
  phone!: string;
}

class VerifyOtpDto {
  @IsString() @IsNotEmpty() phone!: string;
  @IsString() @Matches(/^\d{6}$/) code!: string;
}

const COOKIE_OPTS = {
  httpOnly: true,
  // Cross-site front ends (e.g. vercel.app → onrender.com) need "none" + Secure.
  sameSite: (process.env.COOKIE_SAMESITE ?? "lax") as "lax" | "strict" | "none",
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

@Controller("auth")
export class AuthController {
  constructor(
    private readonly otp: OtpService,
    private readonly sessions: SessionService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** AUTH-001: request OTP. */
  @Post("otp/request")
  @HttpCode(200)
  async requestOtp(@Body() dto: RequestOtpDto) {
    return this.otp.request(dto.phone);
  }

  /** AUTH-001: verify OTP -> create account on first login -> session. */
  @Post("otp/verify")
  @HttpCode(200)
  async verifyOtp(@Body() dto: VerifyOtpDto, @Res({ passthrough: true }) res: Response) {
    await this.otp.verifyByPhone(dto.phone, dto.code);
    const phoneHash = this.otp.phoneHash(dto.phone);
    let user = await this.prisma.user.findUnique({ where: { phone: dto.phone } });
    const isNew = !user;
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          phone: dto.phone,
          name: "",
          roleGrants: {
            create: { role: "player", scopeType: "self", scopeId: "self" },
          },
        },
      });
      await this.audit.record({
        actorId: user.id,
        action: "user.created",
        target: user.id,
        after: { phoneHash },
      });
    }
    if (user.status !== "active") throw Errors.forbidden();
    const pair = await this.sessions.issue(user.id);
    res.cookie("access_token", pair.accessToken, { ...COOKIE_OPTS, maxAge: 15 * 60 * 1000 });
    res.cookie("refresh_token", pair.refreshToken, {
      ...COOKIE_OPTS,
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
    return { ok: true, data: { userId: user.id, isNewUser: isNew, profileComplete: user.name !== "" } };
  }

  /** AUTH-001.2 assisted mode: organizer sees pending codes. */
  @Get("otp/pending")
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission({ action: "registration:approve", scope: "tournament", scopeParam: "tournamentId" })
  async pendingOtp() {
    const rows = await this.otp.pendingChallenges();
    return { ok: true, data: rows };
  }

  /** AUTH-002: rotate refresh pair. */
  @Post("refresh")
  @HttpCode(200)
  async refresh(@Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response) {
    const token = req.cookies?.["refresh_token"];
    if (!token) throw Errors.unauthorized();
    const pair = await this.sessions.rotate(token);
    res.cookie("access_token", pair.accessToken, { ...COOKIE_OPTS, maxAge: 15 * 60 * 1000 });
    res.cookie("refresh_token", pair.refreshToken, {
      ...COOKIE_OPTS,
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
    return { ok: true };
  }

  /** AUTH-003: logout current session. */
  @Post("logout")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  async logout(@Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response) {
    if (req.sessionId) await this.sessions.logout(req.sessionId);
    res.clearCookie("access_token", COOKIE_OPTS);
    res.clearCookie("refresh_token", COOKIE_OPTS);
    return { ok: true };
  }

  /** AUTH-003: log out of all devices. */
  @Post("logout-all")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  async logoutAll(@Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response) {
    if (req.userId) await this.sessions.logoutAll(req.userId);
    res.clearCookie("access_token", COOKIE_OPTS);
    res.clearCookie("refresh_token", COOKIE_OPTS);
    return { ok: true };
  }
}
