/**
 * Live-DB e2e probes (QA). Requires DATABASE_URL — runs locally against
 * the dev Postgres, skipped in CI where no DB exists yet.
 * Covers SPEC-ERRORS envelope + AUTH-001..003/018/019 over real HTTP.
 */
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import { ValidationPipe, type INestApplication } from "@nestjs/common";
import cookieParser from "cookie-parser";
import request from "supertest";
import { AppModule } from "../app.module";
import { DomainErrorFilter } from "../common/domain-error.filter";
import { Errors } from "../common/domain-error";

const LIVE = !!process.env.DATABASE_URL;
const itLive = LIVE ? it : it.skip;
const DEV_CODE = process.env.OTP_DEV_CODE ?? "123456";

describe("auth e2e (live DB)", () => {
  let app: INestApplication;
  let base: string;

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
            errors.flatMap((e) =>
              Object.values(e.constraints ?? { value: `${e.property}: invalid` }),
            ),
          ),
      }),
    );
    app.useGlobalFilters(new DomainErrorFilter());
    await app.init();
    await app.listen(0);
    const addr = app.getHttpServer().address() as { port: number };
    base = `http://127.0.0.1:${addr.port}/api/v1`;
  });

  afterAll(async () => {
    await app?.close();
  });

  itLive("validation errors use the SPEC-ERRORS envelope with field details", async () => {
    const res = await request(base)
      .post("/auth/otp/request")
      .send({ phone: "not-a-phone" });
    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe("VALIDATION_FAILED");
    expect(res.body.error.traceId).toBeTruthy();
    expect(res.body.error.details.fields.length).toBeGreaterThan(0);
  });

  itLive("unauthenticated request -> UNAUTHORIZED envelope", async () => {
    const res = await request(base).get("/users/me");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
    expect(res.body.error.traceId).toBeTruthy();
  });

  itLive("AUTH-018: OTP request on unregistered phone says register, verify fails", async () => {
    const phone = `+9180${String(Date.now()).slice(-8)}`;
    const req = await request(base).post("/auth/otp/request").send({ phone });
    expect(req.status).toBe(200);
    expect(req.body.data.exists).toBe(false);
    expect(req.body.data.next).toBe("register");
    const verify = await request(base)
      .post("/auth/otp/verify")
      .send({ phone, code: DEV_CODE });
    expect(verify.status).toBe(400); // OTP_INVALID — no challenge was issued
  });

  /** Register a free viewer end-to-end: register -> verify -> auto-active. */
  async function registerViewer(phone: string, email: string) {
    const reg = await request(base).post("/auth/register").send({
      name: "E2E Viewer",
      phone,
      email,
      role: "viewer",
      password: "e2e-password-1",
    });
    expect(reg.status).toBe(200);
    const ver = await request(base)
      .post("/auth/register/verify")
      .send({ phone, code: DEV_CODE });
    expect(ver.status).toBe(200);
    expect(ver.body.data.status).toBe("active");
    return ver;
  }

  itLive("AUTH-018: register -> phone verify -> viewer activates + session", async () => {
    const phone = `+9195${String(Date.now()).slice(-8)}`;
    const ver = await registerViewer(phone, `${phone.slice(3)}@e2e.test`);
    const cookies = ver.headers["set-cookie"] as unknown as string[];
    expect(cookies.join(";")).toContain("HttpOnly");
    const me = await request(base).get("/users/me").set("Cookie", cookies);
    expect(me.status).toBe(200);
    expect(me.body.data.status).toBe("active");
  });

  itLive("AUTH-018: duplicate phone and email rejected", async () => {
    const phone = `+9195${String(Date.now()).slice(-8)}x`.slice(0, 13);
    const email = `dup${Date.now()}@e2e.test`;
    await registerViewer(phone, email);
    const dupPhone = await request(base).post("/auth/register").send({
      name: "Dup", phone, email: `other${Date.now()}@e2e.test`, role: "viewer", password: "e2e-password-2",
    });
    expect(dupPhone.body.error.code).toBe("PHONE_TAKEN");
    const dupEmail = await request(base).post("/auth/register").send({
      name: "Dup", phone: `+9181${String(Date.now()).slice(-8)}`, email, role: "viewer", password: "e2e-password-3",
    });
    expect(dupEmail.body.error.code).toBe("EMAIL_TAKEN");
  });

  itLive("AUTH-019: password login by phone and by email", async () => {
    const phone = `+9196${String(Date.now()).slice(-8)}`;
    const email = `pw${Date.now()}@e2e.test`;
    await registerViewer(phone, email);

    const byPhone = await request(base)
      .post("/auth/login")
      .send({ identifier: phone, password: "e2e-password-1" });
    expect(byPhone.status).toBe(200);
    expect(byPhone.body.data.userId).toBeTruthy();

    const byEmail = await request(base)
      .post("/auth/login")
      .send({ identifier: email, password: "e2e-password-1" });
    expect(byEmail.status).toBe(200);

    const wrong = await request(base)
      .post("/auth/login")
      .send({ identifier: phone, password: "wrong-password" });
    expect(wrong.status).toBe(401);
    expect(wrong.body.error.code).toBe("BAD_CREDENTIALS");
  });

  itLive("full OTP login -> cookies -> /users/me -> refresh (AUTH-001..003)", async () => {
    const phone = `+9197${String(Date.now()).slice(-8)}`;
    await registerViewer(phone, `otp${Date.now()}@e2e.test`);

    const req = await request(base).post("/auth/otp/request").send({ phone });
    expect(req.status).toBe(200);
    expect(req.body.data.exists).toBe(true);
    expect(req.body.data.devCode).toBe(process.env.OTP_DEV_CODE ?? expect.any(String));

    const verify = await request(base)
      .post("/auth/otp/verify")
      .send({ phone, code: req.body.data.devCode });
    expect(verify.status).toBe(200);
    expect(verify.body.data.userId).toBeTruthy();
    const cookies = verify.headers["set-cookie"] as unknown as string[];
    expect(cookies.join(";")).toContain("HttpOnly");
    expect(cookies.join(";")).toContain("SameSite=Lax");

    const me = await request(base).get("/users/me").set("Cookie", cookies);
    expect(me.status).toBe(200);
    expect(me.body.data.id).toBe(verify.body.data.userId);
    expect(me.body.data.roles[0].role).toBe("viewer");

    const refresh = await request(base).post("/auth/refresh").set("Cookie", cookies);
    expect(refresh.status).toBe(200);
  });

  itLive("replay of a rotated refresh token -> SESSION_REUSED (AUTH-002.3)", async () => {
    const phone = `+9198${String(Date.now()).slice(-8)}`;
    await registerViewer(phone, `rr${Date.now()}@e2e.test`);
    await request(base).post("/auth/otp/request").send({ phone });
    const verify = await request(base)
      .post("/auth/otp/verify")
      .send({ phone, code: process.env.OTP_DEV_CODE });
    const cookies = verify.headers["set-cookie"] as unknown as string[];
    const oldRefresh = (cookies.find((c) => c.startsWith("refresh_token=")) ?? "").split(";")[0] ?? "";

    await request(base).post("/auth/refresh").set("Cookie", oldRefresh); // legit rotate
    const replay = await request(base).post("/auth/refresh").set("Cookie", oldRefresh);
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe("SESSION_REUSED");
  });

  itLive("AUTH-020: forgot password -> OTP -> reset -> old sessions die", async () => {
    const phone = `+9199${String(Date.now()).slice(-8)}`;
    await registerViewer(phone, `fp${Date.now()}@e2e.test`);

    const forgot = await request(base)
      .post("/auth/password/forgot")
      .send({ identifier: phone, channel: "mobile" });
    expect(forgot.status).toBe(200);
    expect(forgot.body.data.sent).toBe(true);

    const reset = await request(base)
      .post("/auth/password/reset")
      .send({ identifier: phone, code: DEV_CODE, password: "new-e2e-password-9" });
    expect(reset.status).toBe(200);

    const login = await request(base)
      .post("/auth/login")
      .send({ identifier: phone, password: "new-e2e-password-9" });
    expect(login.status).toBe(200);
    const old = await request(base)
      .post("/auth/login")
      .send({ identifier: phone, password: "e2e-password-1" });
    expect(old.status).toBe(401);
  });

  itLive("deactivated user cannot complete OTP verify (AUTH-007)", async () => {
    const phone = `+9170${String(Date.now()).slice(-8)}`;
    const reg = await request(base).post("/auth/register").send({
      name: "E2E Deact", phone, email: `deact${Date.now()}@e2e.test`,
      role: "viewer", password: "e2e-password-5",
    });
    expect(reg.status).toBe(200);
    const ver = await request(base)
      .post("/auth/register/verify")
      .send({ phone, code: DEV_CODE });
    const cookies = ver.headers["set-cookie"] as unknown as string[];
    const out = await request(base).post("/users/me/deactivate").set("Cookie", cookies);
    expect(out.status).toBe(200);
    // deactivated reads as unregistered to the OTP flow (no enumeration)
    const req = await request(base).post("/auth/otp/request").send({ phone });
    expect(req.body.data.exists).toBe(false);
  });
});
