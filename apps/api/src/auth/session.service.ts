import { Injectable, Logger } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { createHmac, randomUUID } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";
import { Errors } from "../common/domain-error";

const ACCESS_TTL_SEC = 15 * 60; // AUTH-002: 15 min
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface AccessClaims {
  sub: string; // userId
  sid: string; // session id
}

interface RefreshClaims extends AccessClaims {
  gen: number;
}

@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);
  private readonly pepper = process.env.SESSION_PEPPER ?? "dev-session-pepper";

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  private tokenHash(token: string): string {
    return createHmac("sha256", this.pepper).update(token).digest("hex");
  }

  /** New session family on login. */
  async issue(userId: string): Promise<TokenPair> {
    const family = randomUUID();
    const refreshToken = this.jwt.sign(
      { sub: userId, sid: "pending", fam: family, gen: 0 },
      { expiresIn: `${REFRESH_TTL_MS}ms` },
    );
    const session = await this.prisma.session.create({
      data: {
        userId,
        refreshFamily: family,
        refreshTokenHash: this.tokenHash(refreshToken),
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      },
    });
    // re-sign with real sid
    const refresh = this.jwt.sign(
      { sub: userId, sid: session.id, fam: family, gen: 0 },
      { expiresIn: `${REFRESH_TTL_MS}ms` },
    );
    await this.prisma.session.update({
      where: { id: session.id },
      data: { refreshTokenHash: this.tokenHash(refresh) },
    });
    const access = this.signAccess(userId, session.id);
    return { accessToken: access, refreshToken: refresh };
  }

  private signAccess(userId: string, sid: string): string {
    return this.jwt.sign({ sub: userId, sid }, { expiresIn: ACCESS_TTL_SEC });
  }

  /**
   * AUTH-002: rotate refresh token. Reuse of an already-rotated token
   * (gen < current) => theft => revoke the whole family.
   */
  async rotate(refreshToken: string): Promise<TokenPair> {
    let claims: RefreshClaims;
    try {
      claims = this.jwt.verify<RefreshClaims>(refreshToken);
    } catch {
      throw Errors.sessionExpired();
    }
    const session = await this.prisma.session.findUnique({ where: { id: claims.sid } });
    if (!session || session.revokedAt !== null || session.expiresAt.getTime() < Date.now()) {
      throw Errors.sessionExpired();
    }
    if (claims.gen < session.generation) {
      // stale token presented — reuse detected (AUTH-002 theft handling)
      await this.prisma.session.update({
        where: { id: session.id },
        data: { revokedAt: new Date() },
      });
      this.logger.warn(JSON.stringify({ event: "session.reuse_detected", sid: session.id }));
      throw Errors.sessionReused();
    }
    if (this.tokenHash(refreshToken) !== session.refreshTokenHash) {
      await this.prisma.session.update({
        where: { id: session.id },
        data: { revokedAt: new Date() },
      });
      throw Errors.sessionReused();
    }
    const gen = session.generation + 1;
    const next = this.jwt.sign(
      { sub: session.userId, sid: session.id, fam: session.refreshFamily, gen },
      { expiresIn: `${REFRESH_TTL_MS}ms` },
    );
    await this.prisma.session.update({
      where: { id: session.id },
      data: { generation: gen, refreshTokenHash: this.tokenHash(next) },
    });
    return { accessToken: this.signAccess(session.userId, session.id), refreshToken: next };
  }

  /** AUTH-003: revoke one session family (logout). */
  async logout(sessionId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });
  }

  /** AUTH-003: revoke ALL sessions for a user (log out everywhere). */
  async logoutAll(userId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Access-token verification for the guard. */
  verifyAccess(token: string): AccessClaims {
    return this.jwt.verify<AccessClaims>(token);
  }
}
