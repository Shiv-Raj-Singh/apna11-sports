import { Body, Controller, Get, Param, Post, Req, UseGuards } from "@nestjs/common";
import { IsIn, IsNotEmpty, IsOptional, IsString } from "class-validator";
import { JwtAuthGuard, requireUserId, type AuthedRequest } from "../auth/jwt-auth.guard";
import { MatchLifecycleService } from "./match-lifecycle.service";

class TossDto {
  @IsString() @IsNotEmpty() winnerId!: string;
  @IsIn(["bat", "field"]) decision!: "bat" | "field";
}

class TransitionDto {
  @IsIn(["live", "inningsBreak", "completed", "abandoned", "noResult"]) to!: string;
}

class InterruptionDto {
  @IsIn(["start", "end"]) kind!: "start" | "end";
  @IsString() @IsNotEmpty() reason!: string;
}

class ApproveResultDto {
  @IsString() @IsOptional() winnerId?: string;
  @IsString() @IsOptional() margin?: string;
}

class ReopenDto {
  @IsString() @IsNotEmpty() reason!: string;
}

@Controller("matches")
export class MatchLifecycleController {
  constructor(private readonly svc: MatchLifecycleService) {}

  @Get(":id") // MATCH-008 public view
  async get(@Param("id") id: string) {
    return { ok: true, data: await this.svc.getPublic(id) };
  }

  @Post(":id/toss")
  @UseGuards(JwtAuthGuard)
  async toss(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: TossDto) {
    return { ok: true, data: await this.svc.recordToss(requireUserId(req), id, dto.winnerId, dto.decision) };
  }

  @Post(":id/start")
  @UseGuards(JwtAuthGuard)
  async start(@Req() req: AuthedRequest, @Param("id") id: string) {
    return { ok: true, data: await this.svc.start(requireUserId(req), id) };
  }

  @Post(":id/status")
  @UseGuards(JwtAuthGuard)
  async transition(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: TransitionDto) {
    return { ok: true, data: await this.svc.transition(requireUserId(req), id, dto.to) };
  }

  @Post(":id/interruptions")
  @UseGuards(JwtAuthGuard)
  async interruption(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: InterruptionDto) {
    return { ok: true, data: await this.svc.interruption(requireUserId(req), id, dto.kind, dto.reason) };
  }

  @Post(":id/result")
  @UseGuards(JwtAuthGuard)
  async result(@Req() req: AuthedRequest, @Param("id") id: string) {
    return { ok: true, data: await this.svc.computeResult(requireUserId(req), id) };
  }

  @Post(":id/result/approve")
  @UseGuards(JwtAuthGuard)
  async approve(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: ApproveResultDto) {
    return { ok: true, data: await this.svc.approveResult(requireUserId(req), id, dto.winnerId, dto.margin) };
  }

  @Post(":id/reopen")
  @UseGuards(JwtAuthGuard)
  async reopen(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: ReopenDto) {
    return { ok: true, data: await this.svc.reopen(requireUserId(req), id, dto.reason) };
  }
}
