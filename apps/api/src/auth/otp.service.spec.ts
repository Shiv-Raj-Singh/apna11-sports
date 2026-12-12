import { describe, expect, it, vi } from "vitest";
import { createHash, createHmac } from "node:crypto";
import { OtpService } from "./otp.service";
import type { OtpSender } from "./otp-sender";
import { prismaMock } from "../test/prisma-mock";
import type { PrismaService } from "../prisma/prisma.service";

const sender: OtpSender = { channel: "console", send: vi.fn().mockResolvedValue(undefined) };

const hash = (phone: string) => createHash("sha256").update(phone).digest("hex");
const codeHash = (phone: string, code: string) =>
  createHmac("sha256", process.env.OTP_PEPPER ?? "dev-pepper-not-secret")
    .update(`${phone}:${code}`)
    .digest("hex");

function service(db = prismaMock()) {
  return new OtpService(db as unknown as PrismaService, sender);
}

describe("OtpService (AUTH-001)", () => {
  it("issues a challenge with hashed phone + hashed code, 10-min expiry", async () => {
    const db = prismaMock();
    const res = await service(db).request("+919876543210");
    expect(res.challengeId).toBeTruthy();
    const c = db.otpChallenge.rows[0]!;
    expect(c.phoneHash).toBe(hash("+919876543210"));
    expect(c.phone).toBeUndefined(); // PII never stored
    expect(c.codeHash).toMatch(/^[a-f0-9]{64}$/);
    expect((c.expiresAt as Date).getTime() - Date.now()).toBeLessThanOrEqual(600_000);
  });

  it("dev mode returns the code so tests can verify; verify then burns it", async () => {
    const db = prismaMock();
    const res = await service(db).request("+919876543210");
    expect(res.devCode).toMatch(/^\d{6}$/);
    expect(await service(db).verifyByPhone("+919876543210", res.devCode!)).toBe(true);
    expect(db.otpChallenge.rows[0]!.usedAt).toBeTruthy(); // single-use
  });

  it("second verify of the same code fails after burn", async () => {
    const db = prismaMock();
    const svc = service(db);
    const { devCode } = await svc.request("+919876543210");
    await svc.verifyByPhone("+919876543210", devCode!);
    await expect(svc.verifyByPhone("+919876543210", devCode!)).rejects.toThrow();
  });

  it("wrong code increments attempts; locks after 5", async () => {
    const db = prismaMock();
    const svc = service(db);
    await svc.request("+919876543210");
    for (let i = 0; i < 4; i++) {
      await expect(svc.verifyByPhone("+919876543210", "000000")).rejects.toThrow(/incorrect/i);
    }
    await expect(svc.verifyByPhone("+919876543210", "000000")).rejects.toThrow(/attempts|locked/i);
    expect(db.otpChallenge.rows[0]!.attempts).toBe(5);
    expect(db.otpChallenge.rows[0]!.usedAt).toBeTruthy(); // burned on lock
  });

  it("re-request invalidates the prior unused challenge", async () => {
    const db = prismaMock();
    const svc = service(db);
    await svc.request("+919876543210");
    // bypass resend cooldown by aging the first challenge
    db.otpChallenge.rows[0]!.createdAt = new Date(Date.now() - 120_000);
    await svc.request("+919876543210");
    expect(db.otpChallenge.rows[0]!.usedAt).toBeTruthy();
    expect(db.otpChallenge.rows[1]!.usedAt).toBeNull();
  });

  it("resend cooldown rejects immediate re-request (SEC-004)", async () => {
    const db = prismaMock();
    const svc = service(db);
    await svc.request("+919876543210");
    await expect(svc.request("+919876543210")).rejects.toThrow(/wait|rate/i);
  });

  it("expired challenge rejected", async () => {
    const db = prismaMock();
    const svc = service(db);
    await db.otpChallenge.create({
      data: {
        phoneHash: hash("+919000000000"),
        codeHash: codeHash("+919000000000", "112233"),
        expiresAt: new Date(Date.now() - 1000),
      },
    });
    await expect(svc.verifyByPhone("+919000000000", "112233")).rejects.toThrow(/expired/i);
  });

  it("pendingChallenges lists only live, unused challenges (assisted mode)", async () => {
    const db = prismaMock();
    await db.otpChallenge.create({
      data: { phoneHash: hash("+911"), codeHash: "x", expiresAt: new Date(Date.now() + 60_000) },
    });
    await db.otpChallenge.create({
      data: { phoneHash: hash("+912"), codeHash: "y", expiresAt: new Date(Date.now() - 60_000) },
    });
    const rows = await service(db).pendingChallenges();
    expect(rows).toHaveLength(1);
  });
});
