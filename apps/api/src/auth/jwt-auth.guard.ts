import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { SessionService } from "./session.service";
import { Errors } from "../common/domain-error";

export interface AuthedRequest extends Request {
  userId?: string;
  sessionId?: string;
}

/** Bearer access-token auth (httpOnly cookie or Authorization header). */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly sessions: SessionService) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const token =
      req.cookies?.["access_token"] ??
      req.headers.authorization?.replace(/^Bearer /, "");
    if (!token) throw Errors.unauthorized();
    try {
      const claims = this.sessions.verifyAccess(token);
      req.userId = claims.sub;
      req.sessionId = claims.sid;
      return true;
    } catch {
      throw Errors.unauthorized();
    }
  }
}

/** Guard-ran marker: throws if userId absent (exactOptionalPropertyTypes-safe). */
export function requireUserId(req: AuthedRequest): string {
  if (!req.userId) throw Errors.unauthorized();
  return req.userId;
}
