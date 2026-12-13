/**
 * QA e2e for the identity platform (AUTH-018/019/021/023, FEE-002/008/009,
 * ADMIN-001..006). Live DB required — skipped without DATABASE_URL.
 * Seeds a superAdmin directly (bootstrap path is admin-seeded, not API).
 */
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import { ValidationPipe, type INestApplication } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import cookieParser from "cookie-parser";
import request from "supertest";
import { AppModule } from "../app.module";
import { DomainErrorFilter } from "../common/domain-error.filter";
import { Errors } from "../common/domain-error";

const LIVE = !!process.env.DATABASE_URL;
const itLive = LIVE ? it : it.skip;
const DEV_CODE = process.env.OTP_DEV_CODE ?? "123456";
const prisma = new PrismaClient();

describe("identity platform e2e (live DB)", () => {
  let app: INestApplication;
  let base: string;
  let adminCookie: string[] = [];

  beforeAll(async () => {
    if (!LIVE) return;
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        exceptionFactory: (errors) =>
          Errors.validationFailed(
            errors.flatMap((e) => Object.values(e.constraints ?? { value: "invalid" })),
          ),
      }),
    );
    app.useGlobalFilters(new DomainErrorFilter());
    await app.init();
    await app.listen(0);
    base = `http://127.0.0.1:${(app.getHttpServer().address() as { port: number }).port}/api/v1`;

    // seeded superAdmin — mirrors the ADMIN_* env bootstrap
    const admin = await prisma.user.create({
      data: {
        phone: `+91700${String(Date.now()).slice(-7)}`,
        email: `admin${Date.now()}@e2e.test`,
        name: "E2E Admin",
        status: "active",
        passwordHash: await bcrypt.hash("admin-pw-1234", 10),
        roleGrants: { create: { role: "superAdmin", scopeType: "global", scopeId: "global" } },
      },
    });
    const login = await request(base)
      .post("/auth/login")
      .send({ identifier: admin.phone, password: "admin-pw-1234" });
    adminCookie = login.headers["set-cookie"] as unknown as string[];
  });

  afterAll(async () => {
    await app?.close();
    await prisma.$disconnect();
  });

  async function register(role: string, suffix: string) {
    const phone = `+916${suffix}${String(Date.now()).slice(-7)}`;
    const email = `${role}${suffix}${Date.now()}@e2e.test`;
    const reg = await request(base).post("/auth/register").send({
      name: `E2E ${role}`, phone, email, role, password: "pw-12345678",
    });
    expect(reg.status).toBe(200);
    const ver = await request(base)
      .post("/auth/register/verify")
      .send({ phone, code: DEV_CODE });
    return { phone, email, ver, userId: reg.body.data.userId };
  }

  itLive("FEE-002/008: player registers -> payment_required -> approve -> active -> login", async () => {
    const { phone, ver, userId } = await register("player", "1");
    expect(ver.body.data.status).toBe("payment_required");
    expect(ver.body.data.amountPaise).toBe(200);

    // pending account cannot sign in (AUTH-018.4 actionable reason)
    const login = await request(base)
      .post("/auth/login")
      .send({ identifier: phone, password: "pw-12345678" });
    expect(login.status).toBe(403);
    expect(login.body.error.code).toBe("ACCOUNT_PENDING");

    // status check is public
    const st = await request(base).post("/auth/register/status").send({ phone });
    expect(st.body.data.payment.status).toBe("pending");

    // admin approves -> account activates + can sign in
    const pay = await request(base)
      .post("/auth/register/payment")
      .send({ paymentRequestId: ver.body.data.paymentRequestId, method: "cash" });
    expect(pay.status).toBe(200);
    const queue = await request(base).get("/admin/payments?status=pending").set("Cookie", adminCookie);
    const pr = queue.body.data.find((r: { userId: string }) => r.userId === userId);
    expect(pr).toBeTruthy();
    const approve = await request(base)
      .post(`/admin/payments/${pr.id}/approve`)
      .set("Cookie", adminCookie);
    expect(approve.status).toBe(200);

    const login2 = await request(base)
      .post("/auth/login")
      .send({ identifier: phone, password: "pw-12345678" });
    expect(login2.status).toBe(200);
  });

  itLive("FEE-009: organizer approved -> canCreateTournament; player cannot create", async () => {
    const org = await register("organizer", "2");
    expect(org.ver.body.data.amountPaise).toBe(500);
    const queue = await request(base).get("/admin/payments?status=pending").set("Cookie", adminCookie);
    const pr = queue.body.data.find((r: { userId: string }) => r.userId === org.userId);
    await request(base).post(`/admin/payments/${pr.id}/approve`).set("Cookie", adminCookie);
    const orgLogin = await request(base)
      .post("/auth/login")
      .send({ identifier: org.phone, password: "pw-12345678" });
    const orgCookie = orgLogin.headers["set-cookie"] as unknown as string[];
    const created = await request(base).post("/tournaments").set("Cookie", orgCookie).send({ name: `QA T ${Date.now()}` });
    expect(created.status).toBe(201);

    const pl = await register("player", "3");
    const q2 = await request(base).get("/admin/payments?status=pending").set("Cookie", adminCookie);
    const pr2 = q2.body.data.find((r: { userId: string }) => r.userId === pl.userId);
    await request(base).post(`/admin/payments/${pr2.id}/approve`).set("Cookie", adminCookie);
    const plLogin = await request(base)
      .post("/auth/login")
      .send({ identifier: pl.phone, password: "pw-12345678" });
    const plCookie = plLogin.headers["set-cookie"] as unknown as string[];
    const denied = await request(base).post("/tournaments").set("Cookie", plCookie).send({ name: "Nope" });
    expect(denied.status).toBe(403);
  });

  itLive("ADMIN-001..006: non-admin gets 403 on every admin route", async () => {
    const v = await register("viewer", "4");
    const cookie = v.ver.headers["set-cookie"] as unknown as string[]; // viewer auto-active
    for (const p of ["/admin/users", "/admin/payments", "/admin/visitors"]) {
      const res = await request(base).get(p).set("Cookie", cookie);
      expect(res.status).toBe(403);
    }
    const users = await request(base).get("/admin/users").set("Cookie", adminCookie);
    expect(users.status).toBe(200);
    expect(users.body.data.total).toBeGreaterThan(0);
    // admin resets a user's password -> mustChangePassword on next login
    const reset = await request(base)
      .post(`/admin/users/${v.userId}/password`)
      .set("Cookie", adminCookie)
      .send({ password: "temp-pass-999" });
    expect(reset.status).toBe(200);
    const relogin = await request(base)
      .post("/auth/login")
      .send({ identifier: v.phone, password: "temp-pass-999" });
    expect(relogin.body.data.mustChangePassword).toBe(true);
  });

  itLive("AUTH-023: pending codes gated to organizers; superAdmin sees queue", async () => {
    const v = await register("viewer", "5");
    const cookie = v.ver.headers["set-cookie"] as unknown as string[];
    const denied = await request(base)
      .get("/auth/otp/pending?tournamentId=t1")
      .set("Cookie", cookie);
    expect(denied.status).toBe(403);
    const ok = await request(base)
      .get("/auth/otp/pending?tournamentId=t1")
      .set("Cookie", adminCookie);
    expect(ok.status).toBe(200);
    expect(Array.isArray(ok.body.data)).toBe(true);
  });

  itLive("AUTH-020: email channel reset works when SMTP absent in dev (devCode path)", async () => {
    const v = await register("viewer", "6");
    const forgot = await request(base)
      .post("/auth/password/forgot")
      .send({ identifier: v.email, channel: "email" });
    expect(forgot.status).toBe(200);
    expect(forgot.body.data.delivery).toBe("email");
    const reset = await request(base)
      .post("/auth/password/reset")
      .send({ identifier: v.email, code: forgot.body.data.devCode, password: "reset-pw-777" });
    expect(reset.status).toBe(200);
    const login = await request(base)
      .post("/auth/login")
      .send({ identifier: v.email, password: "reset-pw-777" });
    expect(login.status).toBe(200);
  });

  itLive("ANLY-001: visit ping stores anonymous + linked visits", async () => {
    const anon = await request(base).post("/analytics/visit").send({ path: "/t/demo-tournament" });
    expect(anon.status).toBe(200);
    const v = await register("viewer", "7");
    const cookie = v.ver.headers["set-cookie"] as unknown as string[];
    const linked = await request(base)
      .post("/analytics/visit")
      .set("Cookie", cookie)
      .send({ path: "/p/x" });
    expect(linked.status).toBe(200);
    const stats = await request(base).get("/admin/visitors?days=1").set("Cookie", adminCookie);
    expect(stats.body.data.totalVisits).toBeGreaterThanOrEqual(2);
    expect(stats.body.data.registeredVisits).toBeGreaterThanOrEqual(1);
  });
});
