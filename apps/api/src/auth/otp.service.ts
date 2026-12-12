import { Inject, Injectable, Logger } from "@nestjs/common";
import { createHash, createHmac, randomInt } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";
import { Errors } from "../common/domain-error";
import type { OtpSender } from "./otp-sender";

const OTP_TTL_MS = 10 * 60 * 1000; // AUTH-001: 10 minutes
const OTP_MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60 * 1000; // SEC-004
const RESEND_WINDOW_MS = 60 * 60 * 1000;
const RESEND_MAX_PER_WINDOW = 5;

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);
  private readonly pepper = process.env.OTP_PEPPER ?? "dev-pepper-not-secret";

  constructor(
    private readonly prisma: PrismaService,
    @Inject("OTP_SENDER") private readonly sender: OtpSender,
  ) {}

  /** Phone is hashed before storage — PII minimization (SEC-*). */
  phoneHash(phone: string): string {
    return createHash("sha256").update(phone).digest("hex");
  }

  private codeHash(phone: string, code: string): string {
    return createHmac("sha256", this.pepper).update(`${phone}:${code}`).digest("hex");
  }

  /**
   * AUTH-001: issue a 6-digit, single-use, 10-min OTP.
   * Re-requesting invalidates any prior unused challenge for the phone.
   * Resend rate-limited per SEC-004.
   */
  async request(phone: string): Promise<{ challengeId: string; expiresInSec: number; devCode?: string }> {
    const phoneHash = this.phoneHash(phone);
    const now = Date.now();

    const recent = await this.prisma.otpChallenge.findMany({
      where: { phoneHash, createdAt: { gt: new Date(now - RESEND_WINDOW_MS) } },
      orderBy: { createdAt: "desc" },
      take: RESEND_MAX_PER_WINDOW,
    });
    if (recent.length >= RESEND_MAX_PER_WINDOW) throw Errors.otpRateLimited();
    const last = recent[0];
    if (last && now - last.createdAt.getTime() < RESEND_COOLDOWN_MS) {
      throw Errors.otpRateLimited();
    }

    // invalidate prior unused challenges (re-request AC)
    await this.prisma.otpChallenge.updateMany({
      where: { phoneHash, usedAt: null },
      data: { usedAt: new Date() },
    });

    const isDev = process.env.NODE_ENV !== "production";
    const devFixed = isDev ? process.env.OTP_DEV_CODE : undefined;
    const code = devFixed ?? String(randomInt(0, 1_000_000)).padStart(6, "0");

    const assisted = this.sender.channel === "assisted";
    const challenge = await this.prisma.otpChallenge.create({
      data: {
        phoneHash,
        codeHash: this.codeHash(phone, code),
        expiresAt: new Date(now + OTP_TTL_MS),
        // assisted mode only: organizer sees phone + code to relay (AUTH-001)
        ...(assisted ? { assistPhone: phone, assistCode: code } : {}),
      },
    });

    try {
      await this.sender.send(phone, code);
    } catch {
      // AUTH-006: log failure without the code; no partial state leaks
      this.logger.warn(JSON.stringify({ event: "otp.delivery_failed", phoneHash }));
      throw Errors.otpDeliveryFailed();
    }

    this.logger.log(JSON.stringify({ event: "otp.requested", phoneHash }));
    const devCode = devFixed ?? (this.sender.channel === "console" ? code : undefined);
    const res: { challengeId: string; expiresInSec: number; devCode?: string } = {
      challengeId: challenge.id,
      expiresInSec: OTP_TTL_MS / 1000,
    };
    if (devCode !== undefined) res.devCode = devCode;
    return res;
  }

  /** Verify by phone+code (the actual API contract). */
  async verifyByPhone(phone: string, code: string): Promise<boolean> {
    const phoneHash = this.phoneHash(phone);
    const challenge = await this.prisma.otpChallenge.findFirst({
      where: { phoneHash, usedAt: null },
      orderBy: { createdAt: "desc" },
    });
    if (!challenge) throw Errors.otpInvalid();
    if (challenge.expiresAt.getTime() < Date.now()) throw Errors.otpExpired();
    if (challenge.attempts >= OTP_MAX_ATTEMPTS) throw Errors.otpLocked();

    if (this.codeHash(phone, code) !== challenge.codeHash) {
      const attempts = challenge.attempts + 1;
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts, usedAt: attempts >= OTP_MAX_ATTEMPTS ? new Date() : null },
      });
      this.logger.warn(JSON.stringify({ event: "otp.failed_attempt", phoneHash, attempts }));
      if (attempts >= OTP_MAX_ATTEMPTS) throw Errors.otpLocked();
      throw Errors.otpInvalid();
    }

    await this.prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { usedAt: new Date(), assistCode: null }, // burn the displayed code
    });
    this.logger.log(JSON.stringify({ event: "otp.verified", phoneHash }));
    return true;
  }

  /** AUTH-001.2 assisted mode: organizer-visible pending challenges. */
  async pendingChallenges(limit = 50) {
    return this.prisma.otpChallenge.findMany({
      where: { usedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      take: limit,
      select: { id: true, assistPhone: true, assistCode: true, expiresAt: true, createdAt: true },
    });
  }
}
