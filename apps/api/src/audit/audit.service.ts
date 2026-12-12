import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

/**
 * AUTH-015: immutable admin audit log. Every privileged action records
 * actor, action, target, before/after. Never update or delete rows.
 */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: {
    actorId: string | null;
    action: string;
    target?: string;
    before?: object;
    after?: object;
  }) {
    return this.prisma.auditEvent.create({
      data: {
        actorId: entry.actorId,
        action: entry.action,
        target: entry.target ?? null,
        ...(entry.before !== undefined ? { before: entry.before as never } : {}),
        ...(entry.after !== undefined ? { after: entry.after as never } : {}),
      },
    });
  }
}
