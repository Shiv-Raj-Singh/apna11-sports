import { describe, expect, it, vi } from "vitest";
import { rateLimit } from "./rate-limit";
import { publicMatch } from "../fixtures/fixtures.service";
import { TournamentsService } from "../tournaments/tournaments.service";
import { FixturesService } from "../fixtures/fixtures.service";
import { StatsService } from "../stats/stats.service";
import { PermissionService } from "../auth/permissions";
import { AuditService } from "../audit/audit.service";
import { ScoringService } from "../matches/scoring.service";
import { RealtimeService } from "../realtime/realtime.service";
import { prismaMock } from "../test/prisma-mock";
import type { PrismaService } from "../prisma/prisma.service";
import type { NextFunction, Request, Response } from "express";

function req(method: string, ip = "1.2.3.4"): Request {
  return { method, ip } as unknown as Request;
}
function res(): Response & { statusCode: number; body: unknown } {
  const r = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      r.statusCode = code;
      return r;
    },
    json(b: unknown) {
      r.body = b;
      return r;
    },
  };
  return r as unknown as Response & { statusCode: number; body: unknown };
}

describe("rateLimit (SEC-004)", () => {
  it("allows up to max then rejects with 429 in the window", () => {
    const mw = rateLimit({ windowMs: 60_000, max: 3 });
    const next = vi.fn() as unknown as NextFunction;
    for (let i = 0; i < 3; i++) mw(req("POST"), res(), next);
    expect(next).toHaveBeenCalledTimes(3);
    const r = res();
    mw(req("POST"), r, next);
    expect(r.statusCode).toBe(429);
    expect(next).toHaveBeenCalledTimes(3);
  });

  it("separate keys do not share a bucket", () => {
    const mw = rateLimit({ windowMs: 60_000, max: 1 });
    const next = vi.fn() as unknown as NextFunction;
    mw(req("POST", "10.0.0.1"), res(), next);
    mw(req("POST", "10.0.0.2"), res(), next);
    expect(next).toHaveBeenCalledTimes(2);
  });
});

describe("draft gate (SEC-001, DEF-012 class)", () => {
  function svcs() {
    const db = prismaMock();
    const prisma = db as unknown as PrismaService;
    const perms = new PermissionService(prisma);
    const audit = new AuditService(prisma);
    const scoring = new ScoringService(prisma, perms, audit, new RealtimeService());
    return {
      db,
      tournaments: new TournamentsService(prisma, perms, audit),
      fixtures: new FixturesService(prisma, perms, audit),
      stats: new StatsService(prisma, scoring),
    };
  }

  it("draft tournament 404s on detail, fixtures, standings and leaderboard", async () => {
    const { db, tournaments, fixtures, stats } = svcs();
    await db.tournament.create({ data: { id: "tDraft", status: "draft" } });
    await expect(tournaments.getPublic("tDraft")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(fixtures.listPublic("tDraft")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(stats.standings("tDraft")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(stats.leaderboard("tDraft")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("published tournament is visible", async () => {
    const { db, tournaments, stats } = svcs();
    await db.tournament.create({ data: { id: "tLive", status: "live" } });
    await expect(tournaments.getPublic("tLive")).resolves.toBeTruthy();
    await expect(stats.standings("tLive")).resolves.toEqual([]);
  });
});

describe("public whitelist contract (SEC-002)", () => {
  // "code" alone is not forbidden — team.code is public data.
  const FORBIDDEN = /phone|email|dob|birth|token|secret|password|hash|otp|assistCode|grant|audit/i;

  function walk(v: unknown, path: string, hits: string[]) {
    if (v && typeof v === "object") {
      for (const [k, val] of Object.entries(v)) {
        const p = path ? `${path}.${k}` : k;
        if (FORBIDDEN.test(k)) hits.push(p);
        walk(val, p, hits);
      }
    }
  }

  it("publicMatch serializes only whitelisted keys — no PII/auth internals", () => {
    const view = publicMatch({
      id: "m1", tournamentId: "t1", stage: "league", round: 1, stageLabel: "League",
      startsAt: null, status: "live", teamASource: null, teamBSource: null,
      teamA: { id: "a", name: "Alpha", code: "ALP" },
      teamB: { id: "b", name: "Beta", code: "BET" },
      venue: { id: "v1", name: "Ground", locality: "Village" },
      result: { winnerId: null, margin: null, status: "provisional", playerOfMatchId: null },
    } as never);
    const hits: string[] = [];
    walk(view, "", hits);
    expect(hits).toEqual([]);
  });
});
