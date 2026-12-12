import type { PrismaService } from "../prisma/prisma.service";
import { Errors } from "./domain-error";

/**
 * SEC-001/DEF-012 class: a draft tournament is invisible on every public
 * surface — not just the detail route. All public tournament-scoped reads
 * funnel through this one check.
 */
export async function assertTournamentPublished(prisma: PrismaService, tournamentId: string) {
  const t = await prisma.tournament.findUnique({ where: { id: tournamentId }, select: { status: true } });
  if (!t || t.status === "draft") throw Errors.notFound("tournament");
}
