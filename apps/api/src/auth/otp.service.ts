import { Injectable, Logger } from "@nestjs/common";
import { createHash, createHmac, randomInt } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";
import { Errors } from "../common/domain-error";
import {
  AssistedOtpSender,
  ConsoleOtpSender,
  EmailOtpSender,
  FirebaseOtpSender,
} from "./otp-sender";

const OTP_TTL_MS = 10 * 60 * 1000; // AUTH-001: 10 minutes
const OTP_MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60 * 1000; // SEC-004
const RESEND_WINDOW_MS = 60 * 60 * 1000;
const RESEND_MAX_PER_WINDOW = 5;

export type OtpPurpose = "login" | "register" | "password_reset";
export type OtpDelivery = "sms" | "assisted" | "console" | "email";

/**
 * AUTH-001/020/021: 6-digit, 10-min, single-use, hashed OTPs for login,
 * registration phone-verification and password reset. Delivery channel is
 * resolved per request: `firebase` only when flag-on + key present +
 * daily cap not hit; otherwise `assisted` (organizer relay) — AUTH-021.
 */
@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);
  private readonly pepper = process.env.OTP_PEPPER ?? "dev-pepper-not-secret";

  constructor(
    private readonly prisma: PrismaService,
    private readonly console_: ConsoleOtpSender,
    private readonly assisted: AssistedOtpSender,
    private readonly emailSender: EmailOtpSender,
    private readonly firebase: FirebaseOtpSender,
  ) {}

  /** Phone is hashed before storage — PII minimization (SEC-*). */
  phoneHash(phone: string): string {
    return createHash("sha256").update(phone).digest("hex");
  }

  emailHash(email: string): string {
    return createHash("sha256").update(email.toLowerCase().trim()).digest("hex");
  }

  private codeHash(identifier: string, code: string): string {
    return createHmac("sha256", this.pepper).update(`${identifier}:${code}`).digest("hex");
  }

  /**
   * AUTH-021 spend guard: firebase only runs when the flag is on, a key is
   * configured, and today's SMS count is under OTP_SMS_DAILY_CAP (default
   * 25 — village scale, hard ₹0). At/over the cap → assisted, never bill.
   */
  private async resolveChannel(): Promise<"firebase" | "assisted" | "console"> {
    if (process.env.NODE_ENV !== "production") {
      if (process.env.OTP_CHANNEL === "firebase" && this.firebase.enabled()) {
        const sentToday = await this.smsCountToday();
        if (sentToday < this.smsDailyCap()) return "firebase";
      }
      return process.env.OTP_PROVIDER === "assisted" ? "assisted" : "console";
    }
    // production
    if (process.env.OTP_CHANNEL === "firebase" && this.firebase.enabled()) {
      const sentToday = await this.smsCountToday();
      if (sentToday < this.smsDailyCap()) return "firebase";
      this.logger.warn(JSON.stringify({ event: "otp.sms_cap_reached", sentToday }));
    }
    return process.env.OTP_PROVIDER === "console" ? "console" : "assisted";
  }

  private smsDailyCap(): number {
    const n = Number(process.env.OTP_SMS_DAILY_CAP);
    return Number.isFinite(n) && n >= 0 ? n : 25;
  }

  private async smsCountToday(): Promise<number> {
    const dayStart = new Date();
    dayStart.setUTCHours(0, 0, 0, 0);
    return this.prisma.otpChallenge.count({
      where: { channel: "firebase", createdAt: { gte: dayStart } },
    });
  }

  /**
   * AUTH-001: issue an OTP. Re-requesting invalidates prior unused
   * challenges for the same identifier+purpose. Resend rate-limited.
   */
  async request(
    phone: string,
    purpose: OtpPurpose = "login",
    opts?: { deliverToEmail?: string },
  ): Promise<{ challengeId: string; expiresInSec: number; delivery: OtpDelivery; devCode?: string }> {
    const phoneHash = this.phoneHash(phone);
    const now = Date.now();

    const recent = await this.prisma.otpChallenge.findMany({
      where: { phoneHash, purpose, createdAt: { gt: new Date(now - RESEND_WINDOW_MS) } },
      orderBy: { createdAt: "desc" },
      take: RESEND_MAX_PER_WINDOW,
    });
    if (recent.length >= RESEND_MAX_PER_WINDOW) throw Errors.otpRateLimited();
    const last = recent[0];
    if (last && now - last.createdAt.getTime() < RESEND_COOLDOWN_MS) {
      throw Errors.otpRateLimited();
    }

    await this.prisma.otpChallenge.updateMany({
      where: { phoneHash, purpose, usedAt: null },
      data: { usedAt: new Date() },
    });

    const isDev = process.env.NODE_ENV !== "production";
    const devFixed = isDev ? process.env.OTP_DEV_CODE : undefined;
    const code = devFixed ?? String(randomInt(0, 1_000_000)).padStart(6, "0");

    let channel: string | null = null;
    // AUTH-021.4: caller-supplied delivery email wins (registration
    // verification) — SMTP failure falls through to normal resolution.
    if (opts?.deliverToEmail) {
      try {
        await this.emailSender.send(opts.deliverToEmail, code);
        channel = "email";
      } catch (e) {
        this.logger.warn(
          JSON.stringify({ event: "otp.email_delivery_failed", phoneHash, error: String(e) }),
        );
      }
    }
    channel ??= await this.resolveChannel();
    let providerRef: string | null = null;
    try {
      if (channel === "firebase") {
        providerRef = (await this.firebase.send(phone)) as string;
      } else if (channel === "console") {
        await this.console_.send(phone, code);
      } else if (channel === "assisted") {
        await this.assisted.send();
      }
    } catch (e) {
      // AUTH-021.2: ANY provider failure → assisted fallback, same challenge
      // (a raw network throw must not kill the request either).
      this.logger.warn(
        JSON.stringify({ event: "otp.delivery_failed_fallback", channel, phoneHash, error: String(e) }),
      );
      channel = "assisted";
    }

    // assisted + email both keep relay fields populated: the pending-codes
    // screen stays a fallback when email lands in spam (AUTH-021.4).
    const assisted_ = channel === "assisted" || channel === "email";
    const challenge = await this.prisma.otpChallenge.create({
      data: {
        phoneHash,
        purpose,
        channel,
        providerRef,
        codeHash: channel === "firebase" ? `firebase:${purpose}` : this.codeHash(phone, code),
        expiresAt: new Date(now + OTP_TTL_MS),
        ...(assisted_ ? { assistPhone: phone, assistCode: code } : {}),
      },
    });

    this.logger.log(JSON.stringify({ event: "otp.requested", phoneHash, purpose, channel }));
    const delivery: OtpDelivery =
      channel === "firebase"
        ? "sms"
        : channel === "console"
          ? "console"
          : channel === "email"
            ? "email"
            : "assisted";
    const res: { challengeId: string; expiresInSec: number; delivery: OtpDelivery; devCode?: string } = {
      challengeId: challenge.id,
      expiresInSec: OTP_TTL_MS / 1000,
      delivery,
    };
    const devCode = devFixed ?? (channel === "console" ? code : undefined);
    if (devCode !== undefined) res.devCode = devCode;
    return res;
  }

  /** AUTH-020.3: email-channel OTP (password reset). */
  async requestEmail(
    email: string,
    purpose: OtpPurpose = "password_reset",
  ): Promise<{ challengeId: string; expiresInSec: number; delivery: OtpDelivery; devCode?: string }> {
    const normalized = email.toLowerCase().trim();
    const emailHash = this.emailHash(normalized);
    const now = Date.now();

    await this.prisma.otpChallenge.updateMany({
      where: { emailHash, purpose, usedAt: null },
      data: { usedAt: new Date() },
    });

    const isDev = process.env.NODE_ENV !== "production";
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");

    try {
      await this.emailSender.send(normalized, code);
    } catch {
      // AUTH-020.4: unconfigured/failed SMTP — caller offers mobile channel
      throw Errors.channelUnavailable("email");
    }

    const challenge = await this.prisma.otpChallenge.create({
      data: {
        phoneHash: `email:${emailHash}`, // phone column stays non-null; prefixed to avoid clashes
        emailHash,
        purpose,
        channel: "email",
        codeHash: this.codeHash(`email:${emailHash}`, code),
        expiresAt: new Date(now + OTP_TTL_MS),
      },
    });

    this.logger.log(JSON.stringify({ event: "otp.requested", emailHash, purpose, channel: "email" }));
    const res: { challengeId: string; expiresInSec: number; delivery: OtpDelivery; devCode?: string } = {
      challengeId: challenge.id,
      expiresInSec: OTP_TTL_MS / 1000,
      delivery: "email",
    };
    if (isDev && !process.env.SMTP_URL) res.devCode = code;
    return res;
  }

  private async firebaseVerify(providerRef: string, code: string): Promise<boolean> {
    const key = process.env.FIREBASE_API_KEY;
    if (!key) return false;
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPhoneNumber?key=${key}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionInfo: providerRef, code }),
      },
    );
    return res.ok;
  }

  /** Verify by phone+code for a given purpose. Returns the delivery channel used. */
  async verifyByPhone(phone: string, code: string, purpose: OtpPurpose = "login"): Promise<{ channel: string }> {
    const phoneHash = this.phoneHash(phone);
    const challenge = await this.prisma.otpChallenge.findFirst({
      where: { phoneHash, purpose, usedAt: null },
      orderBy: { createdAt: "desc" },
    });
    if (!challenge) throw Errors.otpInvalid();
    if (challenge.expiresAt.getTime() < Date.now()) throw Errors.otpExpired();
    if (challenge.attempts >= OTP_MAX_ATTEMPTS) throw Errors.otpLocked();

    let ok: boolean;
    if (challenge.channel === "firebase" && challenge.providerRef) {
      ok = await this.firebaseVerify(challenge.providerRef, code);
    } else {
      ok = this.codeHash(phone, code) === challenge.codeHash;
    }
    if (!ok) {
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
    this.logger.log(JSON.stringify({ event: "otp.verified", phoneHash, purpose }));
    return { channel: challenge.channel };
  }

  async verifyByEmail(email: string, code: string, purpose: OtpPurpose = "password_reset"): Promise<void> {
    const emailHash = this.emailHash(email);
    const challenge = await this.prisma.otpChallenge.findFirst({
      where: { emailHash, purpose, usedAt: null },
      orderBy: { createdAt: "desc" },
    });
    if (!challenge) throw Errors.otpInvalid();
    if (challenge.expiresAt.getTime() < Date.now()) throw Errors.otpExpired();
    if (challenge.attempts >= OTP_MAX_ATTEMPTS) throw Errors.otpLocked();

    if (this.codeHash(`email:${emailHash}`, code) !== challenge.codeHash) {
      const attempts = challenge.attempts + 1;
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts, usedAt: attempts >= OTP_MAX_ATTEMPTS ? new Date() : null },
      });
      if (attempts >= OTP_MAX_ATTEMPTS) throw Errors.otpLocked();
      throw Errors.otpInvalid();
    }
    await this.prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { usedAt: new Date() },
    });
  }

  /** AUTH-023: organizer-visible pending challenges (assisted relay). */
  async pendingChallenges(limit = 50) {
    const rows = await this.prisma.otpChallenge.findMany({
      where: { usedAt: null, expiresAt: { gt: new Date() }, assistCode: { not: null } },
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        assistPhone: true,
        assistEmail: true,
        assistCode: true,
        purpose: true,
        expiresAt: true,
        createdAt: true,
      },
    });
    // AUTH-023: phone masked to last 4 — enough for the payer/user to
    // identify their own code when asking the organizer for it.
    return rows.map((r) => ({
      ...r,
      assistPhone: r.assistPhone ? `•••${r.assistPhone.slice(-4)}` : null,
    }));
  }
}
