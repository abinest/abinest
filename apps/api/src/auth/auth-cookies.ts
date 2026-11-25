import { type Response } from "express";

/** HttpOnly session id cookie (opaque raw token). */
export const SID_COOKIE = "sid";

/** Readable CSRF cookie for double-submit. */
export const CSRF_COOKIE = "csrf";

export interface CookieSecureContext {
  isProduction: boolean;
  /** True when the request arrived over HTTPS (or trusted proxy says so). */
  requestSecure: boolean;
}

/** `Secure` in production or whenever the request itself is HTTPS. */
export function cookieSecureFlag(ctx: CookieSecureContext): boolean {
  return ctx.isProduction || ctx.requestSecure;
}

export interface SetAuthCookieOptions {
  secure: boolean;
  /** Absolute max-age for the sid cookie (ms). */
  maxAgeMs: number;
}

function baseOptions(secure: boolean): {
  httpOnly: boolean;
  sameSite: "lax";
  path: string;
  secure: boolean;
} {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure,
  };
}

export function setSidCookie(res: Response, rawToken: string, options: SetAuthCookieOptions): void {
  res.cookie(SID_COOKIE, rawToken, {
    ...baseOptions(options.secure),
    maxAge: options.maxAgeMs,
  });
}

export function clearSidCookie(res: Response, secure: boolean): void {
  res.clearCookie(SID_COOKIE, {
    ...baseOptions(secure),
  });
}

export function setCsrfCookie(res: Response, token: string, options: SetAuthCookieOptions): void {
  res.cookie(CSRF_COOKIE, token, {
    httpOnly: false,
    sameSite: "lax",
    path: "/",
    secure: options.secure,
    maxAge: options.maxAgeMs,
  });
}

export function clearCsrfCookie(res: Response, secure: boolean): void {
  res.clearCookie(CSRF_COOKIE, {
    httpOnly: false,
    sameSite: "lax",
    path: "/",
    secure,
  });
}

export function clearAuthCookies(res: Response, secure: boolean): void {
  clearSidCookie(res, secure);
  clearCsrfCookie(res, secure);
}
