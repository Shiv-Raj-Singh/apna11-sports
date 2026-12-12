import { Body, Controller, Get, Param, Post, Req, UseGuards } from "@nestjs/common";
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";
import { JwtAuthGuard, requireUserId, type AuthedRequest } from "../auth/jwt-auth.guard";
import { ScoringService } from "./scoring.service";
import type { DeliveryInput } from "./scoring.service";

class ExtrasDto {
  @IsIn(["wide", "noBall", "correction"])
  type!: "wide" | "noBall" | "correction";

  @IsInt()
  @Min(0)
  runs!: number;
}

class WicketDto {
  @IsIn([
    "bowled",
    "caught",
    "runOut",
    "stumped",
    "hitWicket",
    "retiredHurt",
    "retiredOut",
    "lbw",
    "handledBall",
    "obstructingField",
  ])
  kind!: string;

  @IsString()
  @IsNotEmpty()
  outPlayerId!: string;

  @IsOptional()
  @IsString({ each: true })
  fielderIds?: string[];
}

class DeliveryDto {
  @IsString()
  @IsNotEmpty()
  idempotencyKey!: string;

  @IsInt()
  @Min(0)
  expectedVersion!: number;

  @IsInt()
  @Min(1)
  innings!: number;

  @IsInt()
  @Min(0)
  over!: number;

  @IsInt()
  @Min(1)
  ball!: number;

  @IsString()
  @IsNotEmpty()
  strikerId!: string;

  @IsString()
  @IsNotEmpty()
  nonStrikerId!: string;

  @IsString()
  @IsNotEmpty()
  bowlerId!: string;

  @IsNumber()
  @Min(0)
  runsOffBat!: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => ExtrasDto)
  extras?: ExtrasDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => WicketDto)
  wicket?: WicketDto;

  @IsOptional()
  @IsBoolean()
  freeHit?: boolean;

  @IsOptional()
  @IsBoolean()
  crossedOnWicket?: boolean;

  @IsOptional()
  @IsString()
  note?: string;
}

class UndoDto {
  @IsInt()
  @Min(0)
  expectedVersion!: number;
}

/** SCORE-001..013: scoring write-path + scorer/admin read surfaces. */
@Controller("matches")
export class ScoringController {
  constructor(private readonly svc: ScoringService) {}

  @Post(":id/deliveries")
  @UseGuards(JwtAuthGuard)
  async record(
    @Req() req: AuthedRequest,
    @Param("id") id: string,
    @Body() dto: DeliveryDto,
  ) {
    return { ok: true, data: await this.svc.recordDelivery(requireUserId(req), id, dto as DeliveryInput) };
  }

  @Post(":id/undo")
  @UseGuards(JwtAuthGuard)
  async undo(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: UndoDto) {
    return { ok: true, data: await this.svc.undo(requireUserId(req), id, dto.expectedVersion) };
  }

  /** PUBLIC-003: public ball-by-ball feed — no auth (P1). */
  @Get(":id/commentary")
  async commentary(@Param("id") id: string) {
    return { ok: true, data: await this.svc.commentary(id) };
  }

  @Get(":id/state")
  @UseGuards(JwtAuthGuard)
  async state(@Req() req: AuthedRequest, @Param("id") id: string) {
    return { ok: true, data: await this.svc.scorerState(requireUserId(req), id) };
  }

  @Get(":id/history")
  @UseGuards(JwtAuthGuard)
  async history(@Req() req: AuthedRequest, @Param("id") id: string) {
    return { ok: true, data: await this.svc.history(requireUserId(req), id) };
  }
}
