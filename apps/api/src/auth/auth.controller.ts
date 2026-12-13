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
import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from "class-validator";
import * as bcrypt from "bcryptjs";
import { OtpService } from "./otp.service";
import { SessionService } from "./session.service";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { JwtAuthGuard, requireUserId, type AuthedRequest } from "./jwt-auth.guard";
import { RequirePermission } from "./permissions.guard";
import { PermissionsGuard } from "./permissions.guard";
import { Errors } from "../common/domain-error";
import { normalizePhone } from "../common/phone";

class RequestOtpDto {
  @IsString()
  @Matches(/^\+?\d{10,15}$/, { message: "phone must be E.164-ish digits" })
  phone!: string;
}

class VerifyOtpDto {
  @IsString() @IsNotEmpty() phone!: string;
  @IsString() @Matches(/^\d{6}$/) code!: string;
}

/** AUTH-018: registration collects identity + role + password. */
class RegisterDto {
  @IsString() @IsNotEmpty() @MaxLength(80) name!: string;
  @IsString() @Matches(/^\+?\d{10,15}$/) phone!: string;
  @IsEmail() email!: string;
  @IsIn(["viewer", "player", "organizer"]) role!: "viewer" | "player" | "organizer";
  @IsString() @MinLength(8) @MaxLength(100) password!: string;
}

class RegisterVerifyDto {
  @IsString() @IsNotEmpty() phone!: string;
  @IsString() @Matches(/^\d{6}$/) code!: string;
}

/** AUTH-019: identifier is email or phone — detected by shape. */
class PasswordLoginDto {
  @IsString() @IsNotEmpty() identifier!: string;
  @IsString() @IsNotEmpty() password!: string;
}

class ForgotPasswordDto {
  @IsString() @IsNotEmpty() identifier!: string;
  @IsIn(["mobile", "email"]) channel!: "mobile" | "email";
}

class ResetPasswordDto {
  @IsString() @IsNotEmpty() identifier!: string;
  @IsString() @Matches(/^\d{6}$/) code!: string;
  @IsString() @MinLength(8) @MaxLength(100) password!: string;
}

class ChangePasswordDto {
  @IsString() @IsOptional() currentPassword?: string;
  @IsString() @MinLength(8) @MaxLength(100) newPassword!: string;
}

const COOKIE_OPTS = {
  httpOnly: true,
  // Cross-site front ends (e.g. vercel.app → onrender.com) need "none" + Secure.
  sameSite: (process.env.COOKIE_SAMESITE ?? "lax") as "lax" | "strict" | "none",
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

/** AUTH-019.3: wrong-password throttle per identifier+IP. */
const pwFails = new Map<string, { count: number; resetAt: number }>();
function pwThrottleKey(identifier: string, ip: string) {
  return `${identifier.toLowerCase()}:${ip}`;
}
function pwCheck(identifier: string, ip: string): boolean {
  const e = pwFails.get(pwThrottleKey(identifier, ip));
  return !e || e.count < 10 || Date.now() > e.resetAt;
}
function pwFail(identifier: string, ip: string) {
  const k = pwThrottleKey(identifier, ip);
  const e = pwFails.get(k);
  pwFails.set(k, {
    count: (e && Date.now() <= e.resetAt ? e.count : 0) + 1,
    resetAt: Date.now() + 10 * 60 * 1000,
  });
}

const PAID_ROLE_FEES: Record<string, number> = {
  player: 200, // ₹2 (FEE-002)
  organizer: 500, // ₹5 incl. tournament capability (FEE-002/009)
};


@Controller("auth")
export class AuthController {
  constructor(
    private readonly otp: OtpService,
    private readonly sessions: SessionService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async issueSession(res: Response, userId: string) {
    const pair = await this.sessions.issue(userId);
    res.cookie("access_token", pair.accessToken, { ...COOKIE_OPTS, maxAge: 15 * 60 * 1000 });
    res.cookie("refresh_token", pair.refreshToken, {
      ...COOKIE_OPTS,
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
  }

  // ---------------- registration (AUTH-018) ----------------

  @Post("register")
  @HttpCode(200)
  async register(@Body() dto: RegisterDto) {
    const phone = normalizePhone(dto.phone);
    const email = dto.email.toLowerCase().trim();

    const [byPhone, byEmail] = await Promise.all([
      this.prisma.user.findUnique({ where: { phone } }),
      this.prisma.user.findUnique({ where: { email } }),
    ]);
    if (byPhone) throw Errors.phoneTaken();
    if (byEmail) throw Errors.emailTaken();

    const user = await this.prisma.user.create({
      data: {
        phone,
        email,
        name: dto.name.trim(),
        status: "pending",
        passwordHash: await bcrypt.hash(dto.password, 10),
        canCreateTournament: dto.role === "organizer" ? true : false, // unlocked on approval
        roleGrants: { create: { role: dto.role, scopeType: "self", scopeId: "self" } },
      },
    });
    await this.audit.record({
      actorId: user.id,
      action: "user.registered",
      target: user.id,
      after: { role: dto.role, phoneHash: this.otp.phoneHash(phone) },
    });

    const sent = await this.otp.request(phone, "register", { deliverToEmail: email });
    return { ok: true, data: { ...sent, next: "verify_phone", userId: user.id } };
  }

  @Post("register/verify")
  @HttpCode(200)
  async registerVerify(@Body() dto: RegisterVerifyDto, @Res({ passthrough: true }) res: Response) {
    const phone = normalizePhone(dto.phone);
    const user = await this.prisma.user.findUnique({ where: { phone }, include: { roleGrants: true } });
    if (!user || user.status !== "pending") throw Errors.otpInvalid();

    const { channel } = await this.otp.verifyByPhone(phone, dto.code, "register");
    // AUTH-021.4: mark the channel actually proven — email-delivered codes
    // verify the inbox, not the handset (phone verification stays TODO).
    await this.prisma.user.update({
      where: { id: user.id },
      data: channel === "email" ? { emailVerifiedAt: new Date() } : { phoneVerifiedAt: new Date() },
    });

    const role = user.roleGrants[0]?.role ?? "player";
    const fee = PAID_ROLE_FEES[role] ?? 0;
    if (fee === 0) {
      // viewers activate immediately (FEE-007.3)
      await this.prisma.user.update({ where: { id: user.id }, data: { status: "active" } });
      await this.issueSession(res, user.id);
      return { ok: true, data: { status: "active", next: "signed_in" } };
    }

    const pr = await this.prisma.paymentRequest.create({
      data: {
        userId: user.id,
        action: `account_${role}`,
        amountPaise: fee,
        method: "cash",
        status: "pending",
      },
    });
    return {
      ok: true,
      data: {
        status: "payment_required",
        next: "payment",
        paymentRequestId: pr.id,
        amountPaise: fee,
        methods: ["cash", "upi_qr"],
      },
    };
  }

  /** FEE-008.2: payer picks method / submits UTR or cash note. */
  @Post("register/payment")
  @HttpCode(200)
  async registerPayment(
    @Body() dto: { paymentRequestId: string; method: "cash" | "upi_qr"; refNote?: string },
  ) {
    const pr = await this.prisma.paymentRequest.findUnique({
      where: { id: dto.paymentRequestId },
      include: { user: true },
    });
    if (!pr || pr.status !== "pending") throw Errors.notFound("payment request");
    await this.prisma.paymentRequest.update({
      where: { id: pr.id },
      data: { method: dto.method, refNote: dto.refNote ?? null },
    });
    return {
      ok: true,
      data: {
        status: "pending_approval",
        message:
          dto.method === "cash"
            ? "Your cash payment is being confirmed — you can sign in once an admin approves it."
            : "Send the amount by UPI and submit your UTR — an admin will verify and activate your account.",
      },
    };
  }

  /** FEE-008: status check for pending/rejected accounts (public, no session). */
  @Post("register/status")
  @HttpCode(200)
  async registerStatus(@Body() dto: RequestOtpDto) {
    const phone = normalizePhone(dto.phone);
    const user = await this.prisma.user.findUnique({ where: { phone } });
    if (!user) return { ok: true, data: { status: "not_registered" } };
    const pr = await this.prisma.paymentRequest.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    });
    return {
      ok: true,
      data: {
        status: user.status,
        payment: pr
          ? { status: pr.status, method: pr.method, amountPaise: pr.amountPaise, reason: pr.reason }
          : null,
      },
    };
  }

  /** Re-submit a rejected payment's ref note without a session (FEE-008.2). */
  @Post("register/resubmit-payment")
  @HttpCode(200)
  async resubmitPayment(@Body() dto: { phone: string; method?: "cash" | "upi_qr"; refNote?: string }) {
    const phone = normalizePhone(dto.phone);
    const user = await this.prisma.user.findUnique({ where: { phone } });
    if (!user) throw Errors.accountNotFound();
    const pr = await this.prisma.paymentRequest.findFirst({
      where: { userId: user.id, status: "rejected" },
      orderBy: { createdAt: "desc" },
    });
    if (!pr) throw Errors.notFound("rejected payment request");
    await this.prisma.paymentRequest.update({
      where: { id: pr.id },
      data: {
        status: "pending",
        method: dto.method ?? pr.method,
        refNote: dto.refNote ?? pr.refNote,
        reason: null,
      },
    });
    return { ok: true, data: { status: "pending_approval" } };
  }

  // ---------------- password sign-in (AUTH-019) ----------------

  @Post("login")
  @HttpCode(200)
  async login(
    @Body() dto: PasswordLoginDto,
    @Res({ passthrough: true }) res: Response,
    @Req() req: AuthedRequest,
  ) {
    const id = dto.identifier.trim();
    const ip = req.ip ?? "unknown";
    if (!pwCheck(id, ip)) throw Errors.otpRateLimited();
    const isEmail = id.includes("@");
    const user = await this.prisma.user.findFirst({
      where: isEmail ? { email: id.toLowerCase() } : { phone: normalizePhone(id) },
    });
    if (!user || !user.passwordHash || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      pwFail(id, ip);
      throw Errors.badCredentials(); // generic — no enumeration (AUTH-019.3)
    }
    pwFails.delete(pwThrottleKey(id, ip));
    this.gateStatus(user.status);
    await this.issueSession(res, user.id);
    return {
      ok: true,
      data: {
        userId: user.id,
        status: user.status,
        mustChangePassword: user.mustChangePassword,
        profileComplete: user.name !== "",
      },
    };
  }

  private gateStatus(status: string) {
    if (status === "pending") throw Errors.accountPending();
    if (status === "suspended" || status === "deactivated") throw Errors.accountSuspended();
    if (status === "removed") throw Errors.accountNotFound();
    if (status !== "active") throw Errors.forbidden();
  }

  // ---------------- OTP sign-in (AUTH-001 revised) ----------------

  @Post("otp/request")
  @HttpCode(200)
  async requestOtp(@Body() dto: RequestOtpDto) {
    const phone = normalizePhone(dto.phone);
    const user = await this.prisma.user.findUnique({ where: { phone } });
    // AUTH-018: no account → direct to registration (same response shape,
    // marker only; anti-enumeration preserved by uniform errors elsewhere)
    if (!user) {
      return { ok: true, data: { exists: false, next: "register" } };
    }
    if (user.status === "removed" || user.status === "deactivated") {
      return { ok: true, data: { exists: false, next: "register" } };
    }
    this.gateStatus(user.status);
    const sent = await this.otp.request(phone, "login");
    return { ok: true, data: { exists: true, ...sent } };
  }

  @Post("otp/verify")
  @HttpCode(200)
  async verifyOtp(@Body() dto: VerifyOtpDto, @Res({ passthrough: true }) res: Response) {
    const phone = normalizePhone(dto.phone);
    await this.otp.verifyByPhone(phone, dto.code, "login");
    const user = await this.prisma.user.findUnique({ where: { phone } });
    if (!user) throw Errors.accountNotFound();
    this.gateStatus(user.status);
    await this.issueSession(res, user.id);
    return {
      ok: true,
      data: {
        userId: user.id,
        status: user.status,
        mustChangePassword: user.mustChangePassword,
        profileComplete: user.name !== "",
      },
    };
  }

  /** AUTH-023: organizer sees pending codes for assisted relay. */
  @Get("otp/pending")
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission({ action: "registration:approve", scope: "tournament", scopeParam: "tournamentId" })
  async pendingOtp() {
    const rows = await this.otp.pendingChallenges();
    return { ok: true, data: rows };
  }

  // ---------------- password reset (AUTH-020) ----------------

  @Post("password/forgot")
  @HttpCode(200)
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    const id = dto.identifier.trim();
    const isEmail = id.includes("@");
    const user = await this.prisma.user.findFirst({
      where: isEmail ? { email: id.toLowerCase() } : { phone: normalizePhone(id) },
    });
    // Uniform response — no enumeration (AUTH-019.3)
    if (!user) return { ok: true, data: { sent: true } };

    if (dto.channel === "email") {
      if (!user.email) throw Errors.channelUnavailable("email");
      const sent = await this.otp.requestEmail(user.email, "password_reset");
      return { ok: true, data: { sent: true, ...sent } };
    }
    const sent = await this.otp.request(user.phone, "password_reset");
    return { ok: true, data: { sent: true, ...sent } };
  }

  @Post("password/reset")
  @HttpCode(200)
  async resetPassword(@Body() dto: ResetPasswordDto) {
    const id = dto.identifier.trim();
    const isEmail = id.includes("@");
    const user = await this.prisma.user.findFirst({
      where: isEmail ? { email: id.toLowerCase() } : { phone: normalizePhone(id) },
    });
    if (!user) throw Errors.otpInvalid();

    if (isEmail) await this.otp.verifyByEmail(user.email!, dto.code, "password_reset");
    else await this.otp.verifyByPhone(user.phone, dto.code, "password_reset");

    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(dto.password, 10), mustChangePassword: false },
    });
    await this.sessions.logoutAll(user.id); // AUTH-020.2 — fresh sign-in required
    await this.audit.record({ actorId: user.id, action: "user.password_reset", target: user.id });
    return { ok: true, data: { reset: true } };
  }

  /** ADMIN-004 companion: forced change after admin reset. */
  @Post("password/change")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  async changePassword(@Req() req: AuthedRequest, @Body() dto: ChangePasswordDto) {
    const userId = requireUserId(req);
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw Errors.unauthorized();
    if (!user.mustChangePassword) {
      if (!user.passwordHash || !dto.currentPassword || !(await bcrypt.compare(dto.currentPassword, user.passwordHash))) {
        throw Errors.badCredentials();
      }
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await bcrypt.hash(dto.newPassword, 10), mustChangePassword: false },
    });
    await this.sessions.logoutAll(userId);
    return { ok: true, data: { changed: true } };
  }

  // ---------------- sessions (AUTH-002/003) ----------------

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

  @Post("logout")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  async logout(@Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response) {
    if (req.sessionId) await this.sessions.logout(req.sessionId);
    res.clearCookie("access_token", COOKIE_OPTS);
    res.clearCookie("refresh_token", COOKIE_OPTS);
    return { ok: true };
  }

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
