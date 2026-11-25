import { type AuthUser } from "@abinest/contracts";
import { createParamDecorator, type ExecutionContext } from "@nestjs/common";

/** Injects the authenticated user (set by SessionGuard) into a handler param. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => {
    const request = ctx.switchToHttp().getRequest<{ user: AuthUser }>();
    return request.user;
  },
);
