import { Body, Controller, Delete, Get, Param, Post, Req, UseGuards } from "@nestjs/common";
import { ArrayNotEmpty, IsArray, IsInt, IsNotEmpty, IsOptional, IsString } from "class-validator";
import { JwtAuthGuard, requireUserId, type AuthedRequest } from "../auth/jwt-auth.guard";
import { TeamsService } from "./teams.service";

class CreateTeamDto {
  @IsString() @IsNotEmpty() name!: string;
  @IsString() @IsNotEmpty() code!: string;
  @IsString() @IsOptional() village?: string;
}

class SquadAddDto {
  @IsString() @IsNotEmpty() playerId!: string;
  @IsInt() @IsOptional() jerseyNo?: number;
  @IsString() @IsOptional() jerseyName?: string;
}

class XiDto {
  @IsArray() @ArrayNotEmpty() @IsString({ each: true }) playerIds!: string[];
  @IsString() @IsNotEmpty() captainId!: string;
}

class DecideDto {
  @IsString() @IsOptional() reason?: string;
}

@Controller("teams")
export class TeamsController {
  constructor(private readonly svc: TeamsService) {}

  @Get(":id")
  async get(@Param("id") id: string) {
    return { ok: true, data: await this.svc.getPublic(id) };
  }

  @Post(":id/approve")
  @UseGuards(JwtAuthGuard)
  async approve(@Req() req: AuthedRequest, @Param("id") id: string) {
    return { ok: true, data: await this.svc.decide(requireUserId(req), id, true) };
  }

  @Post(":id/reject")
  @UseGuards(JwtAuthGuard)
  async reject(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: DecideDto) {
    return { ok: true, data: await this.svc.decide(requireUserId(req), id, false, dto.reason) };
  }

  @Post(":id/squad")
  @UseGuards(JwtAuthGuard)
  async addSquad(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: SquadAddDto) {
    return { ok: true, data: await this.svc.addToSquad(requireUserId(req), id, dto.playerId, dto.jerseyNo, dto.jerseyName) };
  }

  @Delete(":id/squad/:playerId")
  @UseGuards(JwtAuthGuard)
  async removeSquad(@Req() req: AuthedRequest, @Param("id") id: string, @Param("playerId") playerId: string) {
    return { ok: true, data: await this.svc.removeFromSquad(requireUserId(req), id, playerId) };
  }
}

@Controller("tournaments/:tournamentId/teams")
export class TournamentTeamsController {
  constructor(private readonly svc: TeamsService) {}

  @Get()
  async list(@Param("tournamentId") tid: string) {
    return { ok: true, data: await this.svc.listForTournament(tid) };
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  async create(@Req() req: AuthedRequest, @Param("tournamentId") tid: string, @Body() dto: CreateTeamDto) {
    return { ok: true, data: await this.svc.create(requireUserId(req), tid, dto) };
  }
}

@Controller("matches/:matchId/xi")
@UseGuards(JwtAuthGuard)
export class XiController {
  constructor(private readonly svc: TeamsService) {}

  @Post()
  async submit(@Req() req: AuthedRequest, @Param("matchId") matchId: string, @Body() dto: XiDto & { teamId: string }) {
    return { ok: true, data: await this.svc.submitXi(requireUserId(req), matchId, dto.teamId, dto.playerIds, dto.captainId) };
  }
}
