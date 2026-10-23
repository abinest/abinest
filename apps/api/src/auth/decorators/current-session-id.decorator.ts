import { createParamDecorator, type ExecutionContext } from "@nestjs/common";

/** Injects the authenticated session row id set by SessionGuard. */
export const CurrentSessionId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest<{ sessionId?: string }>();
    return request.sessionId ?? "";
  },
);
