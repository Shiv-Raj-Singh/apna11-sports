import { describe, expect, it } from "vitest";
import { hasPermission, ROLE_PERMISSIONS, type Grant } from "./permissions";

const g = (role: string, scopeType: string, scopeId: string): Grant => ({ role, scopeType, scopeId });

describe("hasPermission (AUTH-013)", () => {
  it("superAdmin global grant covers everything everywhere", () => {
    const grants = [g("superAdmin", "global", "global")];
    expect(hasPermission(grants, "delivery:create", "match", "m1")).toBe(true);
    expect(hasPermission(grants, "tournament:manage", "global", "global")).toBe(true);
  });

  it("scorer can score only within the granted match scope", () => {
    const grants = [g("scorer", "match", "m1")];
    expect(hasPermission(grants, "delivery:create", "match", "m1")).toBe(true);
    expect(hasPermission(grants, "delivery:create", "match", "m2")).toBe(false);
  });

  it("tournamentAdmin manages only their tournament", () => {
    const grants = [g("tournamentAdmin", "tournament", "t1")];
    expect(hasPermission(grants, "fixture:update", "tournament", "t1")).toBe(true);
    expect(hasPermission(grants, "fixture:update", "tournament", "t2")).toBe(false);
    expect(hasPermission(grants, "delivery:create", "match", "m9")).toBe(false); // scope mismatch
  });

  it("player role has no admin permissions", () => {
    const grants = [g("player", "self", "u1")];
    expect(hasPermission(grants, "player:register", "self", "u1")).toBe(true);
    expect(hasPermission(grants, "registration:approve", "tournament", "t1")).toBe(false);
  });

  it("every role in the matrix has a defined permission set (no missing role)", () => {
    for (const role of ["superAdmin","tournamentAdmin","organizer","teamOwner","captain","scorer","umpire","player"]) {
      expect(ROLE_PERMISSIONS[role as keyof typeof ROLE_PERMISSIONS]).toBeDefined();
    }
  });
});
