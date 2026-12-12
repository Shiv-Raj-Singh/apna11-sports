import { Controller, Get } from "@nestjs/common";

/**
 * RES-005: /health (process alive) and /ready (dependencies reachable).
 * Domain modules register readiness checks here as they land.
 */
@Controller()
export class HealthController {
  @Get("health")
  health() {
    return { status: "ok", uptime: process.uptime() };
  }

  @Get("ready")
  ready() {
    // Epic 0: no dependencies wired yet. DB readiness check lands with
    // the first real module (PrismaService.$queryRaw`SELECT 1`).
    return { status: "ok", checks: {} };
  }
}
