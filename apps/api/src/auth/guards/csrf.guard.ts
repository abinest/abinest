import { ErrorCode } from "@abinest/contracts";
import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { type Request } from "express";

import { AppException } from "../../common/errors/app.exception";
import { AppConfigService } from "../../config/app-config.service";
import { CSRF_COOKIE } from "../auth-cookies";
import { CSRF_HEADER, verifyCsrfPair } from "../csrf";
import { SKIP_CSRF_KEY } from "../decorators/skip-csrf.decorator";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Rejects state-changing requests without a valid Origin/Referer and a
 * matching signed CSRF double-submit pair.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(
    private readonly config: AppConfigService,
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const method = req.method.toUpperCase();
    if (SAFE_METHODS.has(method)) {
      return true;
    }

    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_CSRF_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) {
      return true;
    }

    if (!this.isAllowedOrigin(req)) {
      throw new AppException(ErrorCode.FORBIDDEN, {
        detail: "Cross-site origin is not allowed.",
      });
    }

    // Typed as always present, but undefined on a request cookie-parser never saw.
    const cookies = req.cookies as Partial<Record<string, string>> | undefined;
    const cookieValue = cookies?.[CSRF_COOKIE];
    const headerRaw = req.headers[CSRF_HEADER];
    const headerValue = Array.isArray(headerRaw) ? headerRaw[0] : headerRaw;

    if (!verifyCsrfPair(this.config.deriveKey("csrf"), cookieValue, headerValue)) {
      throw new AppException(ErrorCode.FORBIDDEN, {
        detail: "CSRF token missing or invalid.",
      });
    }

    return true;
  }

  private isAllowedOrigin(req: Request): boolean {
    const origin = req.headers.origin;
    const referer = req.headers.referer;
    const candidate =
      typeof origin === "string" && origin.length > 0 ? origin : this.hostFromReferer(referer);

    if (!candidate) {
      // Same-origin navigations and some clients omit Origin; allow when Host matches.
      return true;
    }

    const allowlist = this.config.corsOrigins;
    if (allowlist.length > 0) {
      return allowlist.includes(candidate);
    }

    // Empty allowlist in non-prod matches CORS (`origin: true`). Vite's
    // changeOrigin proxy rewrites Host, so comparing to Host would reject
    // the panel origin (localhost:5173 vs localhost:3000).
    if (!this.config.isProduction) {
      return true;
    }

    try {
      const url = new URL(candidate);
      const host = req.headers.host;
      return Boolean(host && url.host === host);
    } catch {
      return false;
    }
  }

  private hostFromReferer(referer: string | undefined): string | undefined {
    if (!referer) {
      return undefined;
    }
    try {
      return new URL(referer).origin;
    } catch {
      return undefined;
    }
  }
}
