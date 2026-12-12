import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { AuthedRequest } from "./jwt-auth.guard";
import { PermissionService, hasPermission, type ScopeType } from "./permissions";
import { Errors } from "../common/domain-error";

export const PERMISSION_KEY = "required_permission";
export interface PermissionSpec {
  action: string; // "resource:action"
  scope: ScopeType;
  scopeParam: string; // request param/body field holding scopeId
}
export const RequirePermission = (spec: PermissionSpec) =>
  SetMetadata(PERMISSION_KEY, spec);

/**
 * AUTH-013: server-side permission enforcement. Scope id resolves from
 * route params, body, or query — `tournamentId`/`matchId`/`teamId`.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly perms: PermissionService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const spec = this.reflector.get<PermissionSpec>(PERMISSION_KEY, ctx.getHandler());
    if (!spec) return true;
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    if (!req.userId) throw Errors.unauthorized();
    const scopeId =
      (req.params as Record<string, string>)[spec.scopeParam] ??
      (req.body as Record<string, string>)?.[spec.scopeParam] ??
      (req.query as Record<string, string>)[spec.scopeParam];
    if (!scopeId) throw Errors.forbidden();
    const grants = await this.perms.grantsFor(req.userId);
    if (!hasPermission(grants, spec.action, spec.scope, scopeId)) {
      throw Errors.forbidden();
    }
    return true;
  }
}
