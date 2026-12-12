import { Controller, Get, HttpException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

/**
 * RES-005: /health (process alive) and /ready (dependencies reachable).
 */
@Controller()
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("health")
  health() {
    return { status: "ok", uptime: process.uptime() };
  }

  @Get("ready")
  async ready() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: "ok", checks: { db: "ok" } };
    } catch {
      throw new HttpException({ status: "fail", checks: { db: "unreachable" } }, 503);
    }
  }
}
