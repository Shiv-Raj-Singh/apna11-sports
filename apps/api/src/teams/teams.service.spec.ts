import { describe, expect, it, vi } from "vitest";
import { TeamsService } from "./teams.service";
import { PermissionService } from "../auth/permissions";
import { AuditService } from "../audit/audit.service";
import { prismaMock, type PrismaMock } from "../test/prisma-mock";
import type { PrismaService } from "../prisma/prisma.service";

/** DomainError details.fields carries the reasons; assert there. */
async function expectValidation(p: Promise<unknown>, pattern: RegExp) {
  try {
    await p;
  } catch (e) {
    const d = e as { code?: string; details?: { fields?: string[] } };
    expect(d.code).toBe("VALIDATION_FAILED");
    expect((d.details?.fields ?? []).join(" ")).toMatch(pattern);
    return;
  }
  throw new Error("expected rejection");
}

function setup(db: PrismaMock) {
  const perms = new PermissionService(db as unknown as PrismaService);
  const audit = new AuditService(db as unknown as PrismaService);
  const svc = new TeamsService(db as unknown as PrismaService, perms, audit);
  return { svc, auditSpy: vi.spyOn(audit, "record") };
}

async function seed(db: PrismaMock, opts: { squadSize?: number; playing?: number } = {}) {
  await db.tournament.create({
    data: { id: "t1", config: { squadSize: opts.squadSize ?? 15, playingSquadSize: opts.playing ?? 11 } },
  });
  await db.team.create({ data: { id: "team1", tournamentId: "t1", status: "approved" } });
  await db.roleGrant.create({
    data: { userId: "owner", role: "teamOwner", scopeType: "team", scopeId: "team1" },
  });
  await db.roleGrant.create({
    data: { userId: "admin", role: "tournamentAdmin", scopeType: "tournament", scopeId: "t1" },
  });
}

const approvePlayer = async (db: PrismaMock, playerId: string) =>
  db.tournamentRegistration.create({
    data: { tournamentId: "t1", playerId, status: "approved" },
  });

describe("TeamsService squads (TEAM-004)", () => {
  it("owner adds an approved-registered player; audited", async () => {
    const db = prismaMock();
    await seed(db);
    await approvePlayer(db, "p1");
    const { svc } = setup(db);
    const m = await svc.addToSquad("owner", "team1", "p1", 7, "Raju");
    expect(m.playerId).toBe("p1");
    expect(db.auditEvent.rows.at(-1)!.action).toBe("squad.player_added");
  });

  it("rejects a player without approved registration", async () => {
    const db = prismaMock();
    await seed(db);
    const { svc } = setup(db);
    await expectValidation(svc.addToSquad("owner", "team1", "ghost"), /approved registration/i);
  });

  it("enforces one-squad-per-tournament (OQ-PLAYER-02)", async () => {
    const db = prismaMock();
    await seed(db);
    await db.team.create({ data: { id: "team2", tournamentId: "t1", status: "approved" } });
    await approvePlayer(db, "p1");
    await db.squadMember.create({ data: { teamId: "team2", playerId: "p1" } });
    const { svc } = setup(db);
    await expectValidation(svc.addToSquad("owner", "team1", "p1"), /another squad/i);
  });

  it("enforces squadSize cap", async () => {
    const db = prismaMock();
    await seed(db, { squadSize: 2 });
    await approvePlayer(db, "p1"); await approvePlayer(db, "p2"); await approvePlayer(db, "p3");
    const { svc } = setup(db);
    await svc.addToSquad("owner", "team1", "p1");
    await svc.addToSquad("owner", "team1", "p2");
    await expectValidation(svc.addToSquad("owner", "team1", "p3"), /full/i);
  });

  it("non-manager cannot add", async () => {
    const db = prismaMock();
    await seed(db);
    await approvePlayer(db, "p1");
    await db.user.create({ data: { id: "rando" } });
    const { svc } = setup(db);
    await expect(svc.addToSquad("rando", "team1", "p1")).rejects.toThrow();
  });
});

describe("TeamsService playing XI (TEAM-006/007)", () => {
  it("locks exactly N distinct players, captain in XI", async () => {
    const db = prismaMock();
    await seed(db, { playing: 3 });
    await db.match.create({ data: { id: "m1", tournamentId: "t1", teamAId: "team1", teamBId: "other" } });
    for (const p of ["p1", "p2", "p3"]) {
      await approvePlayer(db, p);
      await db.squadMember.create({ data: { teamId: "team1", playerId: p } });
    }
    const { svc } = setup(db);
    const out = await svc.submitXi("owner", "m1", "team1", ["p1", "p2", "p3"], "p2");
    expect(out.captainId).toBe("p2");
    expect(db.playingXi.rows).toHaveLength(3);
    expect(db.playingXi.rows.find((r) => r.playerId === "p2")!.role).toBe("captain");
    expect(db.auditEvent.rows.at(-1)!.action).toBe("xi.locked");
  });

  it("rejects wrong count / non-squad / captain outside XI", async () => {
    const db = prismaMock();
    await seed(db, { playing: 3 });
    await db.match.create({ data: { id: "m1", tournamentId: "t1", teamAId: "team1", teamBId: "other" } });
    for (const p of ["p1", "p2", "p3"]) {
      await approvePlayer(db, p);
      await db.squadMember.create({ data: { teamId: "team1", playerId: p } });
    }
    const { svc } = setup(db);
    await expectValidation(svc.submitXi("owner", "m1", "team1", ["p1", "p2"], "p1"), /exactly 3/);
    await expectValidation(svc.submitXi("owner", "m1", "team1", ["p1", "p2", "p9"], "p1"), /squad member/);
    await expectValidation(svc.submitXi("owner", "m1", "team1", ["p1", "p2", "p3"], "p9"), /captain/);
  });

  it("TEAM-006: assigned scorer may lock lineups before first delivery; not after (MATCH-002)", async () => {
    const db = prismaMock();
    await seed(db, { playing: 3 });
    await db.match.create({
      data: { id: "m1", tournamentId: "t1", teamAId: "team1", teamBId: "other", activeScorerId: "u-scorer" },
    });
    for (const p of ["p1", "p2", "p3"]) {
      await approvePlayer(db, p);
      await db.squadMember.create({ data: { teamId: "team1", playerId: p } });
    }
    const { svc } = setup(db);
    // scorer holds no team/tournament grants — still allowed pre-match
    await expect(svc.submitXi("u-scorer", "m1", "team1", ["p1", "p2", "p3"], "p1")).resolves.toBeTruthy();
    // after the first delivery the same scorer is locked out
    await db.delivery.create({ data: { matchId: "m1" } });
    await expect(svc.submitXi("u-scorer", "m1", "team1", ["p1", "p2", "p3"], "p1")).rejects.toThrow();
    await expect(svc.submitXi("admin", "m1", "team1", ["p1", "p2", "p3"], "p1")).resolves.toBeTruthy();
  });

  it("TEAM-006: a non-manager, non-scorer user cannot lock lineups", async () => {
    const db = prismaMock();
    await seed(db, { playing: 3 });
    await db.match.create({
      data: { id: "m1", tournamentId: "t1", teamAId: "team1", teamBId: "other", activeScorerId: "u-scorer" },
    });
    for (const p of ["p1", "p2", "p3"]) {
      await approvePlayer(db, p);
      await db.squadMember.create({ data: { teamId: "team1", playerId: p } });
    }
    const { svc } = setup(db);
    await expect(svc.submitXi("rando", "m1", "team1", ["p1", "p2", "p3"], "p1")).rejects.toThrow();
  });

  it("after first delivery, only tournament admin can change XI (MATCH-002)", async () => {
    const db = prismaMock();
    await seed(db, { playing: 3 });
    await db.match.create({ data: { id: "m1", tournamentId: "t1", teamAId: "team1", teamBId: "other" } });
    for (const p of ["p1", "p2", "p3"]) {
      await approvePlayer(db, p);
      await db.squadMember.create({ data: { teamId: "team1", playerId: p } });
    }
    await db.delivery.create({ data: { matchId: "m1" } });
    const { svc } = setup(db);
    await expect(svc.submitXi("owner", "m1", "team1", ["p1", "p2", "p3"], "p1")).rejects.toThrow();
    await expect(svc.submitXi("admin", "m1", "team1", ["p1", "p2", "p3"], "p1")).resolves.toBeTruthy();
  });
});
