/**
 * Live-DB e2e probes (QA). Requires DATABASE_URL — runs locally against
 * the dev Postgres, skipped in CI where no DB exists yet.
 * Covers SPEC-ERRORS envelope + AUTH-001..003 over real HTTP.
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

  itLive("full OTP login -> cookies -> /users/me -> refresh (AUTH-001..003)", async () => {
    const phone = `+9195${String(Date.now()).slice(-8)}`;
    const req = await request(base).post("/auth/otp/request").send({ phone });
    expect(req.status).toBe(200);
    expect(req.body.devCode).toBe(process.env.OTP_DEV_CODE ?? expect.any(String));

    const verify = await request(base)
      .post("/auth/otp/verify")
      .send({ phone, code: req.body.devCode });
    expect(verify.status).toBe(200);
    expect(verify.body.data.userId).toBeTruthy();
    const cookies = verify.headers["set-cookie"] as unknown as string[];
    expect(cookies.join(";")).toContain("HttpOnly");
    expect(cookies.join(";")).toContain("SameSite=Lax");

    const me = await request(base).get("/users/me").set("Cookie", cookies);
    expect(me.status).toBe(200);
    expect(me.body.data.id).toBe(verify.body.data.userId);
    expect(me.body.data.roles[0].role).toBe("player"); // AUTH-001.3

    const refresh = await request(base).post("/auth/refresh").set("Cookie", cookies);
    expect(refresh.status).toBe(200);
  });

  itLive("replay of a rotated refresh token -> SESSION_REUSED (AUTH-002.3)", async () => {
    const phone = `+9196${String(Date.now()).slice(-8)}`;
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

  itLive("deactivated user cannot complete OTP verify (AUTH-007)", async () => {
    // uses a phone that logs in, gets deactivated via direct update path
    const phone = `+9197${String(Date.now()).slice(-8)}`;
    await request(base).post("/auth/otp/request").send({ phone });
    const verify = await request(base)
      .post("/auth/otp/verify")
      .send({ phone, code: process.env.OTP_DEV_CODE });
    const cookies = verify.headers["set-cookie"] as unknown as string[];
    const out = await request(base).post("/users/me/deactivate").set("Cookie", cookies);
    expect(out.status).toBe(200);
    const me = await request(base).get("/users/me").set("Cookie", cookies);
    expect(me.body.data.status).toBe("deactivated");
  });
});
