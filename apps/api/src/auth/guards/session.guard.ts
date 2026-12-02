import { type AuthUser, ErrorCode } from "@abinest/contracts";
import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { type Request, type Response } from "express";

import { AppException } from "../../common/errors/app.exception";
import { AppConfigService } from "../../config/app-config.service";
import { SID_COOKIE, clearSidCookie, cookieSecureFlag } from "../auth-cookies";
import { ALLOW_EXPIRED_PASSWORD_KEY } from "../decorators/allow-expired-password.decorator";
import { ALLOW_UNVERIFIED_KEY } from "../decorators/allow-unverified.decorator";
import { IS_PUBLIC_KEY } from "../decorators/public.decorator";
import { type AuthenticatedSession, SessionService } from "../session.service";

type AuthedRequest = Request & {
  user?: AuthUser;
  sessionId?: string;
  cookies?: Record<string, string | undefined>;
};

/** Global guard: loads the caller from the `sid` cookie unless `@Public()`. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
    private readonly config: AppConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const http = context.switchToHttp();
    const req = http.getRequest<AuthedRequest>();
    const res = http.getResponse<Response>();
    // Typed as always present, but undefined on a request cookie-parser never saw.
    const cookies = req.cookies as Partial<Record<string, string>> | undefined;
    const raw = cookies?.[SID_COOKIE];

    let session: AuthenticatedSession;
    try {
      session = await this.sessions.authenticate(raw);
      req.user = {
        userId: session.userId,
        email: session.email,
        role: session.role,
      };
      req.sessionId = session.sessionId;
    } catch (error) {
      if (raw) {
        clearSidCookie(
          res,
          cookieSecureFlag({
            isProduction: this.config.isProduction,
            requestSecure: req.secure,
          }),
        );
      }
      if (error instanceof AppException) {
        throw error;
      }
      throw new AppException(ErrorCode.UNAUTHORIZED, { detail: "Invalid session." });
    }

    const allowUnverified = this.reflector.getAllAndOverride<boolean>(ALLOW_UNVERIFIED_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (session.emailVerificationPending && !allowUnverified) {
      throw new AppException(ErrorCode.EMAIL_NOT_VERIFIED, {
        detail: "Verify your email address to continue.",
      });
    }

    const allowExpired = this.reflector.getAllAndOverride<boolean>(ALLOW_EXPIRED_PASSWORD_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (session.passwordExpired && !allowExpired) {
      throw new AppException(ErrorCode.AUTH_PASSWORD_EXPIRED, {
        detail: "Your password has expired. Change it to continue.",
      });
    }

    return true;
  }
}
