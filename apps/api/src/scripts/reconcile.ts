/* RES-004/006/008 reconciliation sweep — detects and repairs drift in
 * derived data, and flags stuck states. Idempotent; every repair emits a
 * structured log + an audit row (system actor, null actorId).
 *
 * Run on a schedule (cron / CI): pnpm -C apps/api reconcile
 */
import { PrismaClient } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { PermissionService } from "../auth/permissions";
import { AuditService } from "../audit/audit.service";
import { RealtimeService } from "../realtime/realtime.service";
import { ScoringService } from "../matches/scoring.service";
import { StatsService } from "../stats/stats.service";

const STUCK_MATCH_HOURS = Number(process.env.STUCK_MATCH_HOURS ?? 24);

function log(level: "info" | "warn", entry: Record<string, unknown>) {
  process.stdout.write(`${JSON.stringify({ level, ts: new Date().toISOString(), ...entry })}\n`);
}

async function main() {
  const prisma = new PrismaService() as PrismaService & PrismaClient;
  const perms = new PermissionService(prisma);
  const audit = new AuditService(prisma);
  const rt = new RealtimeService();
  const scoring = new ScoringService(prisma, perms, audit, rt);
  const stats = new StatsService(prisma, scoring);
  const summary = { statsRepaired: 0, statsFailed: 0, stuckMatches: 0 };

  // RES-004: approved results whose stats stamp is missing or predates the
  // last (re)approval have drifted — rebuild them from the delivery log.
  const stale = await prisma.$queryRaw<{ match_id: string }[]>`
    SELECT "match_id" FROM "match_results"
    WHERE "status" = 'approved'
      AND ("stats_recomputed_at" IS NULL OR "stats_recomputed_at" < "approved_at")
  `;
  for (const { match_id: matchId } of stale) {
    try {
      await stats.recomputeMatch(matchId);
      summary.statsRepaired += 1;
      log("info", { event: "reconcile.stats_repaired", matchId });
    } catch (err) {
      summary.statsFailed += 1;
      log("warn", { event: "reconcile.stats_failed", matchId, err: String(err) });
    }
  }
  if (summary.statsRepaired > 0) {
    await audit.record({
      actorId: null,
      action: "reconcile.stats_repaired",
      after: { count: summary.statsRepaired },
    });
  }

  // RES-006: live matches with no event and no delivery for N hours are
  // orphaned states — flag them; do not auto-mutate the scoring record.
  const cutoff = new Date(Date.now() - STUCK_MATCH_HOURS * 3600 * 1000);
  const live = await prisma.match.findMany({
    where: { status: "live" },
    select: { id: true, updatedAt: true, tournamentId: true },
  });
  for (const m of live) {
    const latest = await prisma.matchEvent.findFirst({
      where: { matchId: m.id },
      orderBy: { at: "desc" },
      select: { at: true },
    });
    const lastActivity = latest?.at ?? m.updatedAt;
    if (lastActivity < cutoff) {
      summary.stuckMatches += 1;
      log("warn", { event: "reconcile.stuck_match", matchId: m.id, tournamentId: m.tournamentId, lastActivity });
      await audit.record({
        actorId: null,
        action: "reconcile.stuck_match_flagged",
        target: m.id,
        after: { lastActivity, hoursIdle: Math.round((Date.now() - lastActivity.getTime()) / 3600000) },
      });
    }
  }

  log("info", { event: "reconcile.done", ...summary });
  await prisma.$disconnect();
}

main().catch((e) => {
  process.stderr.write(`${e}\n`);
  process.exit(1);
});
