import {
  ConnectedSocket,
  MessageBody,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import type { Server, Socket } from "socket.io";
import { RealtimeService } from "./realtime.service";
import { SessionService } from "../auth/session.service";
import { PermissionService, hasPermission } from "../auth/permissions";
import { PrismaService } from "../prisma/prisma.service";

/**
 * `/scorer` namespace — JWT-authenticated (SPEC-REALTIME). Token comes
 * from `handshake.auth.token` or the access_token cookie. Room join is
 * allowed only for the match's active scorer or a tournament admin.
 */
@WebSocketGateway({ namespace: "/scorer", cors: { origin: true, credentials: true } })
export class ScorerGateway implements OnGatewayInit {
  @WebSocketServer() server!: Server;

  constructor(
    private readonly rt: RealtimeService,
    private readonly sessions: SessionService,
    private readonly perms: PermissionService,
    private readonly prisma: PrismaService,
  ) {}

  afterInit(server: Server) {
    this.rt.bindScorer(server);
  }

  private tokenFrom(socket: Socket): string | null {
    const auth = socket.handshake.auth as Record<string, unknown> | undefined;
    if (typeof auth?.token === "string") return auth.token;
    const cookie = socket.handshake.headers.cookie ?? "";
    const pair = cookie.split(";").map((p) => p.trim()).find((p) => p.startsWith("access_token="));
    return pair ? decodeURIComponent(pair.slice("access_token=".length)) : null;
  }

  @SubscribeMessage("subscribe")
  async subscribe(@ConnectedSocket() socket: Socket, @MessageBody() body: { matchId?: string }) {
    if (typeof body?.matchId !== "string") return { ok: false, error: "matchId required" };
    const token = this.tokenFrom(socket);
    if (!token) return { ok: false, error: "UNAUTHORIZED" };
    let userId: string;
    try {
      userId = this.sessions.verifyAccess(token).sub;
    } catch {
      return { ok: false, error: "SESSION_EXPIRED" };
    }
    const match = await this.prisma.match.findUnique({ where: { id: body.matchId } });
    if (!match) return { ok: false, error: "NOT_FOUND" };
    if (match.activeScorerId !== userId) {
      const grants = await this.perms.grantsFor(userId);
      const admin =
        grants.some((g) => g.role === "superAdmin" && g.scopeType === "global") ||
        hasPermission(grants, "delivery:create", "tournament", match.tournamentId);
      if (!admin) return { ok: false, error: "FORBIDDEN" };
    }
    await socket.join(RealtimeService.room(body.matchId));
    return { ok: true };
  }
}
