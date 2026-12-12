import { Body, Controller, Get, Param, Post, Req, UseGuards } from "@nestjs/common";
import { IsNotEmpty, IsString } from "class-validator";
import { JwtAuthGuard, requireUserId, type AuthedRequest } from "../auth/jwt-auth.guard";
import { StatsService } from "./stats.service";
import { MatchLifecycleService } from "../matches/match-lifecycle.service";

class PotmDto {
  @IsString() @IsNotEmpty() playerId!: string;
}

/** POINTS-* + STAT-*: public computed outcomes + organizer POTM (STAT-008). */
@Controller()
export class StatsController {
  constructor(
    private readonly svc: StatsService,
    private readonly lifecycle: MatchLifecycleService,
  ) {}

  @Get("tournaments/:id/standings")
  async standings(@Param("id") id: string) {
    return { ok: true, data: await this.svc.standings(id) };
  }

  @Get("tournaments/:id/leaderboard")
  async leaderboard(@Param("id") id: string) {
    return { ok: true, data: await this.svc.leaderboard(id) };
  }

  /** STAT-005: partnerships per wicket for one match (public, derived). */
  @Get("matches/:id/partnerships")
  async partnerships(@Param("id") id: string) {
    return { ok: true, data: await this.svc.partnerships(id) };
  }

  @Get("players/:id/stats")
  async playerStats(@Param("id") id: string) {
    return { ok: true, data: await this.svc.playerCareer(id) };
  }

  /** STAT-008: organizer selects Player of the Match (audited). */
  @Post("matches/:id/player-of-match")
  @UseGuards(JwtAuthGuard)
  async potm(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: PotmDto) {
    return { ok: true, data: await this.lifecycle.setPlayerOfMatch(requireUserId(req), id, dto.playerId) };
  }
}
