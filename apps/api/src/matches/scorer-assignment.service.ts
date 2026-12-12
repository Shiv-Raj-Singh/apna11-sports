import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { hasPermission, PermissionService } from "../auth/permissions";
import { Errors } from "../common/domain-error";

/**
 * AUTH-014 / MATCH-005: scorer assignment + mid-match reassignment.
 * Exactly one active scorer per match — enforced by atomically revoking
 * the prior scorer's match-scoped grant inside the same transaction that
 * installs the new one. Every change is an audited handoff.
 */
@Injectable()
export class ScorerAssignmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly perms: PermissionService,
    private readonly audit: AuditService,
  ) {}

  /** Who is the designated scorer for a match right now. */
  async activeScorer(matchId: string): Promise<string | null> {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: { activeScorerId: true },
    });
    if (!match) throw Errors.notFound("match");
    return match.activeScorerId;
  }

  /** Same, with the scorer's display name for the manage console. */
  async activeScorerDetail(matchId: string): Promise<{ scorerId: string | null; scorerName: string | null }> {
    const scorerId = await this.activeScorer(matchId);
    if (!scorerId) return { scorerId: null, scorerName: null };
    const user = await this.prisma.user.findUnique({ where: { id: scorerId }, select: { name: true } });
    return { scorerId, scorerName: user?.name ?? null };
  }

  /**
   * Assign or reassign the match scorer. Caller must hold scorer:assign
   * on the match's tournament (organizer / tournamentAdmin per matrix).
   */
  async assign(matchId: string, scorerUserId: string, actorId: string) {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: { tournamentId: true, activeScorerId: true },
    });
    if (!match) throw Errors.notFound("match");

    const grants = await this.perms.grantsFor(actorId);
    const allowed =
      grants.some((g) => g.role === "superAdmin" && g.scopeType === "global") ||
      hasPermission(grants, "scorer:assign", "tournament", match.tournamentId);
    if (!allowed) throw Errors.forbidden();

    const scorer = await this.prisma.user.findUnique({ where: { id: scorerUserId } });
    if (!scorer || scorer.status !== "active") throw Errors.notFound("user");

    const previousScorerId = match.activeScorerId;
    const isReassignment = previousScorerId !== null && previousScorerId !== scorerUserId;

    await this.prisma.$transaction(async (tx) => {
      // end previous scorer's write access immediately (AUTH-014.3)
      await tx.roleGrant.deleteMany({
        where: { role: "scorer", scopeType: "match", scopeId: matchId },
      });
      await tx.roleGrant.create({
        data: { userId: scorerUserId, role: "scorer", scopeType: "match", scopeId: matchId },
      });
      await tx.match.update({
        where: { id: matchId },
        data: { activeScorerId: scorerUserId },
      });
      // MATCH-005/SCORE-011: handoff event in the match log too
      const lastEv = await tx.matchEvent.findFirst({
        where: { matchId },
        orderBy: { seq: "desc" },
      });
      await tx.matchEvent.create({
        data: {
          matchId,
          seq: (lastEv?.seq ?? 0) + 1,
          type: "scorer_change",
          payload: { from: previousScorerId, to: scorerUserId },
        },
      });
      await tx.auditEvent.create({
        data: {
          actorId,
          action: isReassignment ? "scorer.reassigned" : "scorer.assigned",
          target: matchId,
          before: { scorerId: previousScorerId },
          after: { scorerId: scorerUserId },
        },
      });
    });

    return { matchId, scorerId: scorerUserId, previousScorerId, reassigned: isReassignment };
  }

  /**
   * Write-path check used by delivery creation (SCORE-004): the caller
   * must be the match's active scorer, else SCORER_SUPERSEDED.
   */
  async assertActiveScorer(matchId: string, userId: string): Promise<void> {
    const active = await this.activeScorer(matchId);
    if (active !== userId) throw Errors.scorerSuperseded();
  }
}
