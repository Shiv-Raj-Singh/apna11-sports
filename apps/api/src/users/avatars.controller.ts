import { Controller, Get, Param, Res } from "@nestjs/common";
import type { Response } from "express";
import { PrismaService } from "../prisma/prisma.service";
import { Errors } from "../common/domain-error";

/**
 * PLAYER-011: public avatar serve — uploaded photo if set, otherwise the
 * caller renders the role-based default illustration client-side (no bytes
 * stored for defaults; `hasAvatar` in /users/me and player/team payloads
 * tells the client which branch to take).
 */
@Controller("avatars")
export class AvatarsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get(":userId")
  async avatar(@Param("userId") userId: string, @Res() res: Response) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarData: true, avatarMime: true },
    });
    if (!user || !user.avatarData) throw Errors.notFound("avatar");
    res.set({
      "content-type": user.avatarMime ?? "image/webp",
      "cache-control": "public, max-age=3600",
    });
    res.send(user.avatarData);
  }
}
