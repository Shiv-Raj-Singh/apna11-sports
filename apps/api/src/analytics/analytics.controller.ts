import { Body, Controller, HttpCode, Ip, Post, Req } from "@nestjs/common";
import { IsOptional, IsString, MaxLength } from "class-validator";
import { PrismaService } from "../prisma/prisma.service";
import { SessionService } from "../auth/session.service";
import type { AuthedRequest } from "../auth/jwt-auth.guard";

class VisitDto {
  @IsString() @MaxLength(200) path!: string;
  @IsString() @MaxLength(400) @IsOptional() referrer?: string;
}

/**
 * ANLY-001/002: visitor analytics ping. The web app calls this once per
 * unique path per browser session — split hosting (Vercel static) means
 * page views never reach the API otherwise. Signed-in visits get linked
 * to the user when a valid access token rides along; signed-out pings
 * (the majority) stay anonymous. IP is stored raw for admin geo insight —
 * admins only ever see it (ANLY-002).
 */
@Controller("analytics")
export class AnalyticsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
  ) {}

  @Post("visit")
  @HttpCode(200)
  async visit(@Body() dto: VisitDto, @Ip() ip: string, @Req() req: AuthedRequest) {
    const ua = (req.headers["user-agent"] ?? "").slice(0, 300);
    const dayBucket = new Date().toISOString().slice(0, 10);
    let userId: string | null = null;
    const token = req.cookies?.["access_token"] ?? req.headers.authorization?.replace(/^Bearer /, "");
    if (token) {
      try {
        userId = this.sessions.verifyAccess(token).sub;
      } catch {
        /* expired/anonymous — expected for public viewers */
      }
    }
    await this.prisma.visitorLog.create({
      data: {
        path: dto.path.slice(0, 200),
        referrer: dto.referrer?.slice(0, 400) ?? null,
        ip: ip || null,
        ua: ua || null,
        userId,
        dayBucket,
      },
    });
    return { ok: true };
  }
}
