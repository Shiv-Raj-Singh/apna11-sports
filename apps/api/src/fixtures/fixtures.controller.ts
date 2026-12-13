import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
import { IsArray, IsIn, IsInt, IsOptional, IsString } from "class-validator";
import { JwtAuthGuard, requireUserId, type AuthedRequest } from "../auth/jwt-auth.guard";
import { FixturesService, type GenerateInput } from "./fixtures.service";

class GenerateDto {
  @IsIn(["round_robin", "knockout", "hybrid"]) format!: "round_robin" | "knockout" | "hybrid";
  @IsInt() @IsOptional() playoffTeams?: number;
  @IsString() @IsOptional() startDate?: string;
  @IsInt() @IsOptional() matchesPerDay?: number;
  @IsArray() @IsString({ each: true }) @IsOptional() venueIds?: string[];
  @IsInt() @IsOptional() matchDurationMinutes?: number;
}

class EditFixtureDto {
  @IsString() @IsOptional() teamAId?: string;
  @IsString() @IsOptional() teamBId?: string;
  @IsString() @IsOptional() venueId?: string | null;
  @IsString() @IsOptional() startsAt?: string | null;
  @IsString() @IsOptional() reason?: string;
}

@Controller("tournaments/:tournamentId/fixtures")
export class FixturesController {
  constructor(private readonly svc: FixturesService) {}

  @Get()
  async list(@Param("tournamentId") tournamentId: string) {
    return { ok: true, data: await this.svc.listPublic(tournamentId) };
  }

  /** Manage console: unpublished fixtures too (fixture:update). */
  @Get("all")
  @UseGuards(JwtAuthGuard)
  async listAll(@Req() req: AuthedRequest, @Param("tournamentId") tournamentId: string) {
    return { ok: true, data: await this.svc.listForManage(requireUserId(req), tournamentId) };
  }

  @Get("conflicts")
  @UseGuards(JwtAuthGuard)
  async conflicts(@Req() req: AuthedRequest, @Param("tournamentId") tournamentId: string) {
    return { ok: true, data: await this.svc.conflictsFor(tournamentId) };
  }

  @Post("generate")
  @UseGuards(JwtAuthGuard)
  async generate(@Req() req: AuthedRequest, @Param("tournamentId") tournamentId: string, @Body() dto: GenerateDto) {
    return { ok: true, data: await this.svc.generate(requireUserId(req), tournamentId, dto as GenerateInput) };
  }

  @Post("publish")
  @UseGuards(JwtAuthGuard)
  async publish(@Req() req: AuthedRequest, @Param("tournamentId") tournamentId: string) {
    return { ok: true, data: await this.svc.publish(requireUserId(req), tournamentId) };
  }
}

@Controller("matches")
export class FixtureEditController {
  constructor(private readonly svc: FixturesService) {}

  @Patch(":id/fixture")
  @UseGuards(JwtAuthGuard)
  async edit(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: EditFixtureDto) {
    return { ok: true, data: await this.svc.editFixture(requireUserId(req), id, dto) };
  }
}
