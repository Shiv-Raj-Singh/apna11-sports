import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { IsIn, IsISO8601, IsNotEmpty, IsOptional, IsString } from "class-validator";
import { JwtAuthGuard, requireUserId, type AuthedRequest } from "../auth/jwt-auth.guard";
import { PlayersService, type ProfileInput } from "./players.service";

class ProfileDto {
  @IsString() @IsOptional() village?: string;
  @IsString() @IsOptional() battingStyle?: string;
  @IsString() @IsOptional() bowlingStyle?: string;
  @IsString() @IsOptional() category?: string;
  @IsString() @IsOptional() bio?: string;
  @IsISO8601() @IsOptional() dob?: string;
}

class RegisterDto {
  @IsString() @IsNotEmpty() tournamentId!: string;
}

class AvailabilityDto {
  @IsIn(["available", "unavailable", "injured"]) availability!: string;
  @IsString() @IsOptional() note?: string;
}

class DecideDto {
  @IsString() @IsOptional() reason?: string;
}

@Controller("players")
export class PlayersController {
  constructor(private readonly svc: PlayersService) {}

  @Get(":id")
  async publicView(@Param("id") id: string) {
    return { ok: true, data: await this.svc.publicView(id) };
  }

  @Get("me/history")
  @UseGuards(JwtAuthGuard)
  async history(@Req() req: AuthedRequest) {
    return { ok: true, data: await this.svc.history(requireUserId(req)) };
  }

  @Patch("me/profile")
  @UseGuards(JwtAuthGuard)
  async saveProfile(@Req() req: AuthedRequest, @Body() dto: ProfileDto) {
    return { ok: true, data: await this.svc.saveProfile(requireUserId(req), dto as ProfileInput) };
  }

  @Post("me/registrations")
  @UseGuards(JwtAuthGuard)
  async register(@Req() req: AuthedRequest, @Body() dto: RegisterDto) {
    return { ok: true, data: await this.svc.register(requireUserId(req), dto.tournamentId) };
  }

  @Post("me/registrations/:id/withdraw")
  @UseGuards(JwtAuthGuard)
  async withdraw(@Req() req: AuthedRequest, @Param("id") id: string) {
    return { ok: true, data: await this.svc.withdraw(requireUserId(req), id) };
  }

  @Patch("me/registrations/:id/availability")
  @UseGuards(JwtAuthGuard)
  async availability(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: AvailabilityDto) {
    return { ok: true, data: await this.svc.setAvailability(requireUserId(req), id, dto.availability, dto.note) };
  }
}

/** Organizer-side registration management. */
@Controller("tournaments/:tournamentId/registrations")
@UseGuards(JwtAuthGuard)
export class RegistrationsController {
  constructor(private readonly svc: PlayersService) {}

  @Get()
  async queue(@Req() req: AuthedRequest, @Param("tournamentId") tid: string, @Query("status") status?: string) {
    return { ok: true, data: await this.svc.approvalQueue(requireUserId(req), tid, status ?? "pending") };
  }

  @Post(":id/approve")
  async approve(@Req() req: AuthedRequest, @Param("id") id: string) {
    return { ok: true, data: await this.svc.decide(requireUserId(req), id, true) };
  }

  @Post(":id/reject")
  async reject(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: DecideDto) {
    return { ok: true, data: await this.svc.decide(requireUserId(req), id, false, dto.reason) };
  }
}
