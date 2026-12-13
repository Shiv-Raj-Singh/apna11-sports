import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, Res, UseGuards } from "@nestjs/common";
import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";
import type { Response } from "express";
import { JwtAuthGuard, requireUserId, type AuthedRequest } from "../auth/jwt-auth.guard";
import { TournamentsService } from "./tournaments.service";

class AddImageDto {
  @IsIn(["image"]) kind!: "image";
  @IsString() @IsNotEmpty() dataBase64!: string;
  @IsString() @IsNotEmpty() mime!: string;
  @IsString() @IsOptional() @MaxLength(200) caption?: string;
  @IsString() @IsOptional() matchId?: string;
}

class AddVideoDto {
  @IsIn(["video"]) kind!: "video";
  @IsString() @IsNotEmpty() @MaxLength(500) url!: string;
  @IsString() @IsOptional() @MaxLength(200) caption?: string;
  @IsString() @IsOptional() matchId?: string;
}

class UpdateMediaDto {
  @IsString() @IsOptional() @MaxLength(200) caption?: string;
  @IsBoolean() @IsOptional() featured?: boolean;
}

/**
 * TOURNAMENT-012: tournament + match media. Reads are public (village
 * viewers see posters/photos without sign-in); writes need
 * tournament:manage and are audited.
 */
@Controller()
export class MediaController {
  constructor(private readonly svc: TournamentsService) {}

  @Get("tournaments/:id/media")
  async list(@Param("id") id: string, @Query("matchId") matchId?: string) {
    return { ok: true, data: await this.svc.listMedia(id, matchId) };
  }

  /** Public image bytes — same pattern as /avatars/:userId. */
  @Get("media/:mid")
  async serve(@Param("mid") mid: string, @Res() res: Response) {
    const m = await this.svc.serveMedia(mid);
    res.set({ "content-type": m.mime ?? "image/webp", "cache-control": "public, max-age=3600" });
    res.send(m.data);
  }

  @Post("tournaments/:id/media")
  @UseGuards(JwtAuthGuard)
  async add(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: AddImageDto | AddVideoDto) {
    const uid = requireUserId(req);
    const data =
      dto.kind === "video"
        ? await this.svc.addVideo(uid, id, dto)
        : await this.svc.addImage(uid, id, dto);
    return { ok: true, data };
  }

  @Patch("tournaments/:id/media/:mid")
  @UseGuards(JwtAuthGuard)
  async update(@Req() req: AuthedRequest, @Param("id") id: string, @Param("mid") mid: string, @Body() dto: UpdateMediaDto) {
    return { ok: true, data: await this.svc.updateMedia(requireUserId(req), id, mid, dto) };
  }

  @Delete("tournaments/:id/media/:mid")
  @UseGuards(JwtAuthGuard)
  async remove(@Req() req: AuthedRequest, @Param("id") id: string, @Param("mid") mid: string) {
    return { ok: true, data: await this.svc.deleteMedia(requireUserId(req), id, mid) };
  }
}
