/* Backfill: recompute materialized stats + standings for all matches that
 * already have an approved result (Epic 7 data landed after Epic 5 approvals).
 * Run once: pnpm exec tsx src/scripts/backfill-stats.ts
 */
import { PrismaClient } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { PermissionService } from "../auth/permissions";
import { AuditService } from "../audit/audit.service";
import { RealtimeService } from "../realtime/realtime.service";
import { ScoringService } from "../matches/scoring.service";
import { StatsService } from "../stats/stats.service";

async function main() {
  const prisma = new PrismaService() as PrismaService & PrismaClient;
  const perms = new PermissionService(prisma);
  const audit = new AuditService(prisma);
  const rt = new RealtimeService();
  const scoring = new ScoringService(prisma, perms, audit, rt);
  const stats = new StatsService(prisma, scoring);

  const matches = await prisma.match.findMany({
    where: { result: { is: { status: "approved" } } },
    select: { id: true, tournamentId: true, stage: true },
  });
  process.stdout.write(`approved results: ${matches.length}\n`);
  for (const m of matches) {
    await stats.recomputeMatch(m.id);
    process.stdout.write(`recomputed ${m.id} (${m.stage})\n`);
  }
  const touched = [...new Set(matches.filter((m) => m.stage === "league").map((m) => m.tournamentId))];
  process.stdout.write(`standings rebuilt for: ${touched.join(", ") || "none"}\n`);
  await prisma.$disconnect();
}

main().catch((e) => {
  process.stderr.write(`${e}\n`);
  process.exit(1);
});
