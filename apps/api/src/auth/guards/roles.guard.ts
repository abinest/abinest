import { type AuthUser, ErrorCode, type UserRole } from "@abinest/contracts";
import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";

import { AppException } from "../../common/errors/app.exception";
import { ROLES_KEY } from "../decorators/roles.decorator";
import { hasRequiredUserRole } from "../roles/role-hierarchy";

/**
 * Enforces platform-level `@Roles(...)`.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!required || required.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: AuthUser }>();
    const user = request.user;

    if (!user) {
      throw new AppException(ErrorCode.AUTH_UNAUTHENTICATED, {
        detail: "Authentication required.",
      });
    }

    if (!hasRequiredUserRole(user.role, required)) {
      throw new AppException(ErrorCode.AUTH_INSUFFICIENT_ROLE, {
        detail: "Insufficient platform role.",
      });
    }

    return true;
  }
}
