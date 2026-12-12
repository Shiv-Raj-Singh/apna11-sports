import { describe, expect, it } from "vitest";
import { JwtService } from "@nestjs/jwt";
import { SessionService } from "./session.service";
import { prismaMock } from "../test/prisma-mock";
import type { PrismaService } from "../prisma/prisma.service";

const jwt = new JwtService({ secret: "test-secret" });

function service(db = prismaMock()) {
  return new SessionService(db as unknown as PrismaService, jwt);
}

describe("SessionService (AUTH-002/003)", () => {
  it("issues access + refresh pair and a session row", async () => {
    const db = prismaMock();
    const pair = await service(db).issue("user-1");
    expect(pair.accessToken.split(".")).toHaveLength(3);
    expect(pair.refreshToken.length).toBeGreaterThan(20);
    expect(db.session.rows).toHaveLength(1);
    expect(db.session.rows[0]!.generation).toBe(0);
  });

  it("rotate bumps generation and returns a new pair", async () => {
    const db = prismaMock();
    const svc = service(db);
    const p1 = await svc.issue("user-1");
    const p2 = await svc.rotate(p1.refreshToken);
    expect(p2.refreshToken).not.toBe(p1.refreshToken);
    expect(db.session.rows[0]!.generation).toBe(1);
  });

  it("reuse of an old refresh token revokes the whole family (AUTH-002.3)", async () => {
    const db = prismaMock();
    const svc = service(db);
    const p1 = await svc.issue("user-1");
    await svc.rotate(p1.refreshToken); // gen 0 -> 1
    // replay the stolen gen-0 token
    await expect(svc.rotate(p1.refreshToken)).rejects.toThrow();
    expect(db.session.rows[0]!.revokedAt).toBeTruthy();
  });

  it("logout revokes the session and refresh fails after", async () => {
    const db = prismaMock();
    const svc = service(db);
    const p1 = await svc.issue("user-1");
    const sid = db.session.rows[0]!.id as string;
    await svc.logout(sid);
    await expect(svc.rotate(p1.refreshToken)).rejects.toThrow();
  });

  it("logoutAll revokes every session for the user", async () => {
    const db = prismaMock();
    const svc = service(db);
    await svc.issue("user-1");
    await svc.issue("user-1");
    await svc.issue("user-2");
    await svc.logoutAll("user-1");
    const user1 = db.session.rows.filter((r) => r.userId === "user-1");
    expect(user1.every((r) => r.revokedAt)).toBe(true);
    expect(db.session.rows.filter((r) => r.userId === "user-2")[0]!.revokedAt).toBeNull();
  });

  it("verifyAccess returns claims and rejects tampered tokens", async () => {
    const svc = service();
    const pair = await svc.issue("user-9");
    expect(svc.verifyAccess(pair.accessToken).sub).toBe("user-9");
    expect(() => svc.verifyAccess(pair.accessToken.slice(0, -2) + "xx")).toThrow();
  });
});
