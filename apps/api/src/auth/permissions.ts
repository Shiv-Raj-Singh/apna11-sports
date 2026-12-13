import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { Errors } from "../common/domain-error";

export type ScopeType = "global" | "tournament" | "team" | "match" | "self";
export type Role =
  | "superAdmin"
  | "tournamentAdmin"
  | "organizer"
  | "teamOwner"
  | "captain"
  | "scorer"
  | "umpire"
  | "player"
  | "viewer";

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
  viewer: [], // registered watcher — no write permissions (AUTH-018)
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
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { status: true },
    });
    // pending/suspended/removed accounts get no effective permissions.
    // A missing user can't hold grants in a real DB (FK), so only gate
    // when the row exists — keeps unit-test mocks unaffected.
    if (user && user.status !== "active") return [];
    return this.prisma.roleGrant.findMany({
      where: { userId },
      select: { role: true, scopeType: true, scopeId: true },
    });
  }
}

/** Throws forbidden unless actor holds `action` at `scopeType:scopeId`
 * (or is a global superAdmin). Shared by domain services that resolve
 * scope server-side rather than via the route guard. */
export async function assertPermission(
  perms: PermissionService,
  userId: string,
  action: string,
  scopeType: ScopeType,
  scopeId: string,
): Promise<void> {
  const grants = await perms.grantsFor(userId);
  const ok =
    grants.some((g) => g.role === "superAdmin" && g.scopeType === "global") ||
    hasPermission(grants, action, scopeType, scopeId);
  if (!ok) throw Errors.forbidden();
}
