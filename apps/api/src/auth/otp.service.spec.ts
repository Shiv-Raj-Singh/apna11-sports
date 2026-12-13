import { describe, expect, it, vi, beforeEach } from "vitest";
import { createHash, createHmac } from "node:crypto";
import { OtpService } from "./otp.service";
import { prismaMock, type PrismaMock } from "../test/prisma-mock";
import type { PrismaService } from "../prisma/prisma.service";

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const codeHash = (phone: string, code: string) =>
  createHmac("sha256", process.env.OTP_PEPPER ?? "dev-pepper-not-secret")
    .update(`${phone}:${code}`)
    .digest("hex");

function senders() {
  return {
    console_: { channel: "console", send: vi.fn().mockResolvedValue(undefined) },
    assisted: { channel: "assisted", send: vi.fn().mockResolvedValue(undefined) },
    email: { channel: "email", send: vi.fn().mockResolvedValue(undefined) },
    firebase: {
      channel: "firebase",
      enabled: vi.fn().mockReturnValue(false),
      send: vi.fn().mockResolvedValue("session-info-x"),
    },
  };
}

type Senders = ReturnType<typeof senders>;

function service(db: PrismaMock, s: Senders) {
  return new OtpService(
    db as unknown as PrismaService,
    s.console_ as never,
    s.assisted as never,
    s.email as never,
    s.firebase as never,
  );
}

describe("OtpService (AUTH-001/018/020/021)", () => {
  beforeEach(() => {
    delete process.env.OTP_CHANNEL;
    delete process.env.OTP_DEV_CODE;
    delete process.env.OTP_SMS_DAILY_CAP;
    process.env.OTP_PROVIDER = "assisted";
  });

  it("issues a challenge with hashed phone + hashed code, 10-min expiry", async () => {
    const db = prismaMock();
    const s = senders();
    const res = await service(db, s).request("+919876543210");
    expect(res.challengeId).toBeTruthy();
    const c = db.otpChallenge.rows[0]!;
    expect(c.phoneHash).toBe(hash("+919876543210"));
    expect(c.codeHash).toMatch(/^[a-f0-9]{64}$/);
    expect((c.expiresAt as Date).getTime() - Date.now()).toBeLessThanOrEqual(600_000);
  });

  it("AUTH-021: default channel is assisted — code lands in assist_* columns", async () => {
    const db = prismaMock();
    const s = senders();
    const res = await service(db, s).request("+919876543210");
    expect(res.delivery).toBe("assisted");
    expect(res.devCode).toBeUndefined();
    const c = db.otpChallenge.rows[0]!;
    expect(c.channel).toBe("assisted");
    expect(c.assistPhone).toBe("+919876543210");
    expect(c.assistCode).toMatch(/^\d{6}$/);
  });

  it("verify burns the challenge AND the displayed assist code", async () => {
    const db = prismaMock();
    const s = senders();
    const svc = service(db, s);
    await svc.request("+919876543210");
    const code = db.otpChallenge.rows[0]!.assistCode as string;
    await svc.verifyByPhone("+919876543210", code);
    expect(db.otpChallenge.rows[0]!.usedAt).toBeTruthy();
    expect(db.otpChallenge.rows[0]!.assistCode).toBeNull();
    await expect(svc.verifyByPhone("+919876543210", code)).rejects.toThrow();
  });

  it("AUTH-021: firebase enabled but over daily cap falls back to assisted", async () => {
    const db = prismaMock();
    const s = senders();
    process.env.OTP_CHANNEL = "firebase";
    process.env.OTP_SMS_DAILY_CAP = "1";
    s.firebase.enabled = vi.fn().mockReturnValue(true);
    // pre-seed one firebase send today -> cap hit
    await db.otpChallenge.create({
      data: { phoneHash: hash("+910"), codeHash: "x", channel: "firebase", expiresAt: new Date() },
    });
    const res = await service(db, s).request("+919876543210");
    expect(res.delivery).toBe("assisted");
    expect(s.firebase.send).not.toHaveBeenCalled();
  });

  it("AUTH-021: firebase send failure falls back to assisted on the same request", async () => {
    const db = prismaMock();
    const s = senders();
    process.env.OTP_CHANNEL = "firebase";
    s.firebase.enabled = vi.fn().mockReturnValue(true);
    s.firebase.send = vi.fn().mockRejectedValue(new Error("provider down"));
    const res = await service(db, s).request("+919876543210");
    expect(res.delivery).toBe("assisted");
    expect(db.otpChallenge.rows[0]!.channel).toBe("assisted");
  });

  it("firebase channel uses provider sessionInfo, not a local code", async () => {
    const db = prismaMock();
    const s = senders();
    process.env.OTP_CHANNEL = "firebase";
    s.firebase.enabled = vi.fn().mockReturnValue(true);
    const res = await service(db, s).request("+919876543210");
    expect(res.delivery).toBe("sms");
    const c = db.otpChallenge.rows[0]!;
    expect(c.channel).toBe("firebase");
    expect(c.providerRef).toBe("session-info-x");
    expect(c.assistCode).toBeUndefined();
  });

  it("AUTH-021.4: delivery email wins — emailed, phone-keyed, relay-backed", async () => {
    const db = prismaMock();
    const s = senders();
    const svc = service(db, s);
    const res = await svc.request("+919876543210", "register", { deliverToEmail: "user@example.com" });
    expect(res.delivery).toBe("email");
    expect(s.email.send).toHaveBeenCalledWith("user@example.com", expect.any(String));
    const c = db.otpChallenge.rows[0]!;
    expect(c.channel).toBe("email");
    expect(c.phoneHash).toBe(hash("+919876543210")); // phone-keyed — verifyByPhone works
    expect(c.assistCode).toMatch(/^\d{6}$/); // relay backup populated
    const { channel } = await svc.verifyByPhone("+919876543210", c.assistCode as string, "register");
    expect(channel).toBe("email");
  });

  it("AUTH-021.4: SMTP failure falls back to assisted on the same request", async () => {
    const db = prismaMock();
    const s = senders();
    s.email.send = vi.fn().mockRejectedValue(new Error("SMTP_URL not configured"));
    const res = await service(db, s).request("+919876543210", "register", { deliverToEmail: "x@y.z" });
    expect(res.delivery).toBe("assisted");
    expect(db.otpChallenge.rows[0]!.channel).toBe("assisted");
  });

  it("purposes are isolated — a register code cannot log in", async () => {
    const db = prismaMock();
    const s = senders();
    const svc = service(db, s);
    await svc.request("+919876543210", "register");
    const regCode = db.otpChallenge.rows[0]!.assistCode as string;
    await expect(svc.verifyByPhone("+919876543210", regCode, "login")).rejects.toThrow();
    await svc.verifyByPhone("+919876543210", regCode, "register"); // right purpose works
  });

  it("wrong code increments attempts; locks after 5", async () => {
    const db = prismaMock();
    const s = senders();
    const svc = service(db, s);
    await svc.request("+919876543210");
    for (let i = 0; i < 4; i++) {
      await expect(svc.verifyByPhone("+919876543210", "000000")).rejects.toThrow(/incorrect/i);
    }
    await expect(svc.verifyByPhone("+919876543210", "000000")).rejects.toThrow(/attempts|locked/i);
    expect(db.otpChallenge.rows[0]!.attempts).toBe(5);
    expect(db.otpChallenge.rows[0]!.usedAt).toBeTruthy();
  });

  it("re-request invalidates the prior unused challenge", async () => {
    const db = prismaMock();
    const s = senders();
    const svc = service(db, s);
    await svc.request("+919876543210");
    db.otpChallenge.rows[0]!.createdAt = new Date(Date.now() - 120_000); // age past cooldown
    await svc.request("+919876543210");
    expect(db.otpChallenge.rows[0]!.usedAt).toBeTruthy();
    expect(db.otpChallenge.rows[1]!.usedAt).toBeNull();
  });

  it("resend cooldown rejects immediate re-request (SEC-004)", async () => {
    const db = prismaMock();
    const s = senders();
    const svc = service(db, s);
    await svc.request("+919876543210");
    await expect(svc.request("+919876543210")).rejects.toThrow(/wait|rate/i);
  });

  it("expired challenge rejected", async () => {
    const db = prismaMock();
    const s = senders();
    const svc = service(db, s);
    await db.otpChallenge.create({
      data: {
        phoneHash: hash("+919000000000"),
        purpose: "login",
        channel: "assisted",
        codeHash: codeHash("+919000000000", "112233"),
        expiresAt: new Date(Date.now() - 1000),
      },
    });
    await expect(svc.verifyByPhone("+919000000000", "112233")).rejects.toThrow(/expired/i);
  });

  it("AUTH-020: email OTP round-trips via emailHash", async () => {
    const db = prismaMock();
    const s = senders();
    const svc = service(db, s);
    // dev mode without SMTP_URL returns devCode for tests
    const res = await svc.requestEmail("User@Example.com", "password_reset");
    expect(res.delivery).toBe("email");
    expect(s.email.send).toHaveBeenCalledWith("user@example.com", expect.any(String));
    const c = db.otpChallenge.rows[0]!;
    expect(c.emailHash).toBe(hash("user@example.com"));
    await svc.verifyByEmail("user@example.com", res.devCode!, "password_reset");
    expect(c.usedAt).toBeTruthy();
  });

  it("AUTH-023: pendingChallenges lists only live assisted codes", async () => {
    const db = prismaMock();
    const live = {
      phoneHash: hash("+911"), purpose: "login", channel: "assisted",
      assistPhone: "+911", assistCode: "111111",
      codeHash: "x", expiresAt: new Date(Date.now() + 60_000),
    };
    await db.otpChallenge.create({ data: live });
    await db.otpChallenge.create({
      data: { phoneHash: hash("+912"), purpose: "login", channel: "firebase", codeHash: "y", expiresAt: new Date(Date.now() + 60_000) },
    });
    await db.otpChallenge.create({
      data: { phoneHash: hash("+913"), purpose: "login", channel: "assisted", assistCode: "333333", codeHash: "z", expiresAt: new Date(Date.now() - 60_000) },
    });
    const rows = await service(db, senders()).pendingChallenges();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.assistPhone).toBe("•••+911"); // masked to last 4 (AUTH-023)
  });
});
