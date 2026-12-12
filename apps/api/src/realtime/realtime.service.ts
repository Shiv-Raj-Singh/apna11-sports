import { Injectable, Logger } from "@nestjs/common";
import type { Server } from "socket.io";

/**
 * SPEC-REALTIME: single-process Socket.IO fan-out.
 * Hard rule: emit ONLY after DB commit — never broadcast uncommitted
 * data. Events carry match.version; clients resync via REST on gaps.
 */
@Injectable()
export class RealtimeService {
  private readonly logger = new Logger(RealtimeService.name);
  private publicServer?: Server;
  private scorerServer?: Server;

  bindPublic(server: Server) {
    this.publicServer = server;
  }

  bindScorer(server: Server) {
    this.scorerServer = server;
  }

  static room(matchId: string) {
    return `match:${matchId}`;
  }

  /** `match:{id}:update` — public scorecard diff + scorer confirmation. */
  matchUpdate(matchId: string, payload: { version: number } & Record<string, unknown>) {
    const room = RealtimeService.room(matchId);
    this.publicServer?.to(room).emit("update", payload);
    this.scorerServer?.to(room).emit("update", payload);
  }

  /** `tournament:{id}` — table/announcement changes (points-table epic). */
  tournamentUpdate(tournamentId: string, payload: Record<string, unknown>) {
    this.publicServer?.to(`tournament:${tournamentId}`).emit("update", payload);
  }

  hasListeners() {
    return Boolean(this.publicServer ?? this.scorerServer);
  }
}
