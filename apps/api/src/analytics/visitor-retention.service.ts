import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * ANLY-001 AC2: visitor logs roll off after 90 days — analytics, not
 * surveillance. Prunes once at boot (catches downtime gaps) then daily.
 * No scheduler dependency: a bare unref'd interval is enough — a missed
 * tick only means the next one deletes a little more.
 */
@Injectable()
export class VisitorRetentionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(VisitorRetentionService.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    void this.prune();
    this.timer = setInterval(() => void this.prune(), DAY_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private async prune() {
    const cutoff = new Date(Date.now() - 90 * DAY_MS);
    const { count } = await this.prisma.visitorLog.deleteMany({
      where: { ts: { lt: cutoff } },
    });
    if (count > 0) this.logger.log(`pruned ${count} visitor_logs older than 90d`);
  }
}
