import { Body, Controller, Get, Param, Put, Req, UseGuards } from "@nestjs/common";
import { IsNotEmpty, IsString } from "class-validator";
import { JwtAuthGuard, requireUserId, type AuthedRequest } from "../auth/jwt-auth.guard";
import { ScorerAssignmentService } from "./scorer-assignment.service";

class AssignScorerDto {
  @IsString() @IsNotEmpty() userId!: string;
}

/** AUTH-014: assign/reassign the match scorer (organizer / T.Admin). */
@Controller("matches/:matchId/scorer")
@UseGuards(JwtAuthGuard)
export class ScorerAssignmentController {
  constructor(private readonly svc: ScorerAssignmentService) {}

  @Get()
  async current(@Param("matchId") matchId: string) {
    return { ok: true, data: { scorerId: await this.svc.activeScorer(matchId) } };
  }

  @Put()
  async assign(
    @Param("matchId") matchId: string,
    @Body() dto: AssignScorerDto,
    @Req() req: AuthedRequest,
  ) {
    return { ok: true, data: await this.svc.assign(matchId, dto.userId, requireUserId(req)) };
  }
}
