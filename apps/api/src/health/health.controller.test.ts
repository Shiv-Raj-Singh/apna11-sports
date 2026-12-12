import { describe, it, expect } from "vitest";
import { HealthController } from "./health.controller";

describe("HealthController (RES-005)", () => {
  it("NFR-001: health returns ok with uptime", () => {
    const c = new HealthController();
    const res = c.health();
    expect(res.status).toBe("ok");
    expect(res.uptime).toBeGreaterThanOrEqual(0);
  });

  it("ready returns ok with empty checks until deps wired", () => {
    const c = new HealthController();
    expect(c.ready().status).toBe("ok");
  });
});
