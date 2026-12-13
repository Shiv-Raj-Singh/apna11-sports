import { Injectable, Logger } from "@nestjs/common";
import * as nodemailer from "nodemailer";

/**
 * Pluggable OTP delivery (AUTH-021). Channels:
 *  - `console`   — local dev only; throws under NODE_ENV=production
 *  - `assisted`  — code lands in otp_challenges.assist_*; organizer relays
 *                  it from the pending-codes screen (AUTH-023). Always the
 *                  fallback — the row itself IS the delivery.
 *  - `firebase`  — real SMS via Google Identity Platform. Feature-flagged
 *                  (OTP_CHANNEL=firebase + FIREBASE_API_KEY); Google owns
 *                  code generation, so the returned sessionInfo is stored
 *                  in provider_ref for the verify leg.
 *  - `email`     — OTP over SMTP (password-reset channel). Dev falls back
 *                  to console logging; unconfigured prod SMTP throws so the
 *                  caller can offer the mobile channel instead (AUTH-020.4).
 */
export interface OtpSender {
  readonly channel: string;
  /** Sends the code; firebase ignores `code` and returns provider sessionInfo. */
  send(to: string, code: string): Promise<string | void>;
}

export class DeliveryFailed extends Error {}

/** A dead provider must degrade to assisted fast, never stall the request. */
const SEND_TIMEOUT_MS = 10_000;

function withTimeout<T>(p: Promise<T>): Promise<T> {
  return Promise.race([
    p,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new DeliveryFailed("OTP delivery timed out")), SEND_TIMEOUT_MS),
    ),
  ]);
}

@Injectable()
export class ConsoleOtpSender implements OtpSender {
  readonly channel = "console";
  private readonly logger = new Logger("OtpSender");
  async send(phone: string, code: string): Promise<void> {
    // Dev-only channel — LOG-001 structured log; never log codes in prod
    if (process.env.NODE_ENV === "production") {
      throw new DeliveryFailed("console OTP sender must not run in production");
    }
    this.logger.log(JSON.stringify({ event: "otp.dev_code", phone }));
    // code is intentionally logged ONLY in non-production dev mode
    process.stdout.write(`[DEV OTP] ${phone}: ${code}\n`);
  }
}

@Injectable()
export class AssistedOtpSender implements OtpSender {
  readonly channel = "assisted";
  async send(): Promise<void> {
    // No-op: challenge row is the delivery — organizer code-relay screen
    // reads pending challenges via GET /auth/otp/pending (AUTH-023).
  }
}

@Injectable()
export class EmailOtpSender implements OtpSender {
  readonly channel = "email";
  private readonly logger = new Logger("OtpSender");

  private transporter() {
    const url = process.env.SMTP_URL; // smtp://user:pass@smtp.gmail.com:465 etc.
    if (!url) return null;
    return nodemailer.createTransport(url);
  }

  /** Brevo transactional HTTPS API — works on hosts that block SMTP ports. */
  private async sendViaBrevo(email: string, code: string): Promise<void> {
    const key = process.env.BREVO_API_KEY;
    const raw = process.env.BREVO_SENDER?.trim(); // "Name <a@b.c>" or "a@b.c"
    if (!key || !raw) throw new DeliveryFailed("BREVO_API_KEY/BREVO_SENDER not configured");
    const m = raw.match(/^(?:(.+?)\s*<)?([^<>\s]+@[^<>\s]+)>?$/);
    const sender = m ? { name: (m[1] ?? "Apna11 Sports").trim(), email: m[2] } : { name: "Apna11 Sports", email: raw };
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      headers: { "content-type": "application/json", accept: "application/json", "api-key": key },
      body: JSON.stringify({
        sender,
        to: [{ email }],
        subject: "Your Apna11 sign-in code",
        textContent: `Your Apna11 code is ${code}. It expires in 10 minutes. If you did not request it, ignore this mail.`,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      this.logger.warn(JSON.stringify({ event: "otp.brevo_failed", status: res.status, body: body.slice(0, 200) }));
      throw new DeliveryFailed(`brevo ${res.status}`);
    }
  }

  async send(email: string, code: string): Promise<void> {
    if (process.env.BREVO_API_KEY) {
      await this.sendViaBrevo(email, code);
      return;
    }
    const t = this.transporter();
    if (!t) {
      if (process.env.NODE_ENV !== "production") {
        process.stdout.write(`[DEV EMAIL OTP] ${email}: ${code}\n`);
        return;
      }
      throw new DeliveryFailed("SMTP_URL not configured");
    }
    const from = process.env.SMTP_FROM ?? "Apna11 Sports <no-reply@apna11.local>";
    try {
      await withTimeout(t.sendMail({
        from,
        to: email,
        subject: "Your Apna11 sign-in code",
        text: `Your Apna11 code is ${code}. It expires in 10 minutes. If you did not request it, ignore this mail.`,
      }));
    } catch (e) {
      this.logger.warn(JSON.stringify({ event: "otp.email_failed", error: String(e) }));
      throw new DeliveryFailed("SMTP send failed");
    }
  }
}

interface FirebaseSessionInfo {
  sessionInfo: string;
}

/**
 * Google Identity Toolkit phone auth — sendVerificationCode sends a REAL
 * SMS owned by Google's shared sender (no DLT needed). OFF by default;
 * spend guard is enforced in OtpService (OTP_SMS_DAILY_CAP) before this
 * sender is ever invoked — AUTH-021 channel rules.
 */
@Injectable()
export class FirebaseOtpSender implements OtpSender {
  readonly channel = "firebase";
  private readonly logger = new Logger("OtpSender");

  enabled(): boolean {
    return process.env.OTP_CHANNEL === "firebase" && !!process.env.FIREBASE_API_KEY;
  }

  async send(phone: string): Promise<string> {
    const key = process.env.FIREBASE_API_KEY;
    if (!key) throw new DeliveryFailed("FIREBASE_API_KEY not configured");
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:sendVerificationCode?key=${key}`,
      {
        method: "POST",
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ phoneNumber: phone }),
      },
    );
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      this.logger.warn(JSON.stringify({ event: "otp.firebase_failed", status: res.status, body: body.slice(0, 200) }));
      throw new DeliveryFailed(`identity toolkit ${res.status}`);
    }
    const json = (await res.json()) as FirebaseSessionInfo;
    return json.sessionInfo; // -> otp_challenges.provider_ref
  }
}
