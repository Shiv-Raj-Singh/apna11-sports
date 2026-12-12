import { Injectable, Logger } from "@nestjs/common";

/**
 * Pluggable OTP delivery (AUTH-001.2). `console` = local dev only;
 * `assisted` = code shown on organizer dashboard (D-010/OQ-OPS-02);
 * `sms` = real provider — config swap later, no SDK yet.
 */
export interface OtpSender {
  readonly channel: string;
  send(phone: string, code: string): Promise<void>;
}

@Injectable()
export class ConsoleOtpSender implements OtpSender {
  readonly channel = "console";
  private readonly logger = new Logger("OtpSender");
  async send(phone: string, code: string): Promise<void> {
    // Dev-only channel — LOG-001 structured log; never log codes in prod
    if (process.env.NODE_ENV === "production") {
      throw new Error("console OTP sender must not run in production");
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
    // No-op: challenge row is the delivery — organizer dashboard reads
    // pending challenges via GET /auth/otp/pending (OQ-OPS-02).
  }
}

export function buildOtpSender(
  console_: ConsoleOtpSender,
  assisted: AssistedOtpSender,
): OtpSender {
  const mode = process.env.OTP_PROVIDER ?? (process.env.NODE_ENV === "production" ? "assisted" : "console");
  return mode === "assisted" ? assisted : console_;
}
