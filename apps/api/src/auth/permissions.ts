import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

export type ScopeType = "global" | "tournament" | "team" | "match" | "self";
export type Role =
  | "superAdmin"
  | "tournamentAdmin"
  | "organizer"
  | "teamOwner"
  | "captain"
  | "scorer"
  | "umpire"
  | "player";

/**
 * AUTH-013: role -> resource:action permissions. Scopes constrain where
 * a grant applies; superAdmin is global-only `*`.
 */
export const ROLE_PERMISSIONS: Record<Role, string[]> = {
  superAdmin: ["*"],
  tournamentAdmin: [
    "registration:approve",
    "fixture:update",
    "scorer:assign",
    "result:approve",
    "team:manage",
    "xi:set",
    "announcement:create",
    "tournament:manage",
    "role:grant:tournament",
    "delivery:create", // may step in when no scorer (matrix ✓)
  ],
  organizer: [
    "registration:approve",
    "fixture:update",
    "scorer:assign",
    "result:approve",
    "team:manage",
    "xi:set",
    "announcement:create",
  ],
  teamOwner: ["team:manage", "xi:set"],
  captain: ["xi:set"],
  scorer: ["delivery:create"],
  umpire: [],
  player: ["player:register"],
};

export interface Grant {
  role: string;
  scopeType: string;
  scopeId: string;
}

/**
 * Pure resolver — union of role permissions within the requested scope
 * (AUTH-008/013). `scopeId` matches grant's scope; `global` grants and
 * `*` apply everywhere.
 */
export function hasPermission(
  grants: Grant[],
  resourceAction: string,
  scopeType: ScopeType,
  scopeId: string,
): boolean {
  for (const g of grants) {
    const perms = ROLE_PERMISSIONS[g.role as Role];
    if (!perms) continue;
    if (!perms.includes(resourceAction) && !perms.includes("*")) continue;
    if (g.scopeType === "global") return true;
    if (g.scopeType === scopeType && g.scopeId === scopeId) return true;
    // a tournament-scoped grant also covers its team/match children when
    // scopeId is the tournament (resolved by caller passing parent ids)
  }
  return false;
}

@Injectable()
export class PermissionService {
  constructor(private readonly prisma: PrismaService) {}

  async grantsFor(userId: string): Promise<Grant[]> {
    return this.prisma.roleGrant.findMany({
      where: { userId },
      select: { role: true, scopeType: true, scopeId: true },
    });
  }
}
