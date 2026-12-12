import { describe, it, expect } from "vitest";
import { HealthController } from "./health.controller";
import type { PrismaService } from "../prisma/prisma.service";

const fakePrisma = ($queryRaw: () => Promise<unknown>) =>
  ({ $queryRaw }) as unknown as PrismaService;

describe("HealthController (RES-005)", () => {
  it("health returns ok with uptime", () => {
    const c = new HealthController(fakePrisma(async () => []));
    const res = c.health();
    expect(res.status).toBe("ok");
    expect(res.uptime).toBeGreaterThanOrEqual(0);
  });

  it("ready reports db ok when the check query succeeds", async () => {
    const c = new HealthController(fakePrisma(async () => [{ "?column?": 1 }]));
    const res = await c.ready();
    expect(res).toEqual({ status: "ok", checks: { db: "ok" } });
  });

  it("ready returns 503 when the db is unreachable", async () => {
    const c = new HealthController(
      fakePrisma(async () => {
        throw new Error("connection refused");
      }),
    );
    await expect(c.ready()).rejects.toMatchObject({ status: 503 });
  });
});
