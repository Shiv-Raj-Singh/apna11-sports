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

/**
 * `/public` namespace — unauthenticated viewers (SPEC-REALTIME).
 * Clients join `match:{id}` / `tournament:{id}` rooms; payloads are
 * whitelist-serialized by the emitting service (SEC-002).
 */
@WebSocketGateway({ namespace: "/public", cors: { origin: true, credentials: true } })
export class PublicGateway implements OnGatewayInit {
  @WebSocketServer() server!: Server;

  constructor(private readonly rt: RealtimeService) {}

  afterInit(server: Server) {
    this.rt.bindPublic(server);
  }

  @SubscribeMessage("subscribe")
  subscribe(@ConnectedSocket() socket: Socket, @MessageBody() body: { matchId?: string; tournamentId?: string }) {
    if (typeof body?.matchId === "string") void socket.join(RealtimeService.room(body.matchId));
    if (typeof body?.tournamentId === "string") void socket.join(`tournament:${body.tournamentId}`);
    return { ok: true };
  }

  @SubscribeMessage("unsubscribe")
  unsubscribe(@ConnectedSocket() socket: Socket, @MessageBody() body: { matchId?: string; tournamentId?: string }) {
    if (typeof body?.matchId === "string") void socket.leave(RealtimeService.room(body.matchId));
    if (typeof body?.tournamentId === "string") void socket.leave(`tournament:${body.tournamentId}`);
    return { ok: true };
  }
}
