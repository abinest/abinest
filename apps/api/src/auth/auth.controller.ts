import { type AuthUser } from "@abinest/contracts";
import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post, Req, Res } from "@nestjs/common";
import { type Request, type Response } from "express";

import { AppConfigService } from "../config/app-config.service";

import {
  SID_COOKIE,
  clearAuthCookies,
  cookieSecureFlag,
  setCsrfCookie,
  setSidCookie,
} from "./auth-cookies";
import { AuthService } from "./auth.service";
import { createCsrfToken } from "./csrf";
import { AllowExpiredPassword } from "./decorators/allow-expired-password.decorator";
import { AllowUnverified } from "./decorators/allow-unverified.decorator";
import { CurrentSessionId } from "./decorators/current-session-id.decorator";
import { CurrentUser } from "./decorators/current-user.decorator";
import { Public } from "./decorators/public.decorator";
import { ChangePasswordDto } from "./dto/change-password.dto";
import { ConfirmPasswordResetDto } from "./dto/confirm-password-reset.dto";
import { LoginDto } from "./dto/login.dto";
import { RegisterDto } from "./dto/register.dto";
import { RequestPasswordResetDto } from "./dto/request-password-reset.dto";
import { UpdateAvailabilityDto } from "./dto/update-availability.dto";
import { UpdateProfileDto } from "./dto/update-profile.dto";
import { type SessionMeta, SessionService } from "./session.service";

@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    private readonly config: AppConfigService,
  ) {}

  @Public()
  @Get("csrf")
  @HttpCode(HttpStatus.NO_CONTENT)
  issueCsrf(@Req() req: Request, @Res({ passthrough: true }) res: Response): void {
    this.writeCsrfCookie(req, res);
  }

  @Public()
  @Post("register")
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const issued = await this.auth.register(dto, requestMeta(req));
    this.writeSessionCookies(req, res, issued.rawToken);
    return issued.session;
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post("login")
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const issued = await this.auth.login(dto, requestMeta(req));
    this.writeSessionCookies(req, res, issued.rawToken);
    return issued.session;
  }

  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post("logout")
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    // Typed as always present, but undefined on a request cookie-parser never saw.
    const cookies = req.cookies as Partial<Record<string, string>> | undefined;
    const raw = cookies?.[SID_COOKIE];
    await this.auth.logout(raw);
    clearAuthCookies(res, this.secure(req));
  }

  @AllowUnverified()
  @AllowExpiredPassword()
  @Get("me")
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.userId);
  }

  @Patch("me")
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.auth.updateProfile(user.userId, dto);
  }

  @Patch("me/status")
  updateMyStatus(@CurrentUser() user: AuthUser, @Body() dto: UpdateAvailabilityDto) {
    return this.auth.updateAvailability(user.userId, dto);
  }

  @AllowExpiredPassword()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post("password/change")
  async changePassword(
    @CurrentUser() user: AuthUser,
    @CurrentSessionId() sessionId: string,
    @Body() dto: ChangePasswordDto,
  ): Promise<void> {
    await this.auth.changePassword(user.userId, sessionId, dto);
  }

  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post("password/reset/request")
  async requestPasswordReset(@Body() dto: RequestPasswordResetDto): Promise<void> {
    await this.auth.requestPasswordReset(dto.email);
  }

  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post("password/reset/confirm")
  async confirmPasswordReset(@Body() dto: ConfirmPasswordResetDto): Promise<void> {
    await this.auth.confirmPasswordReset(dto);
  }

  private writeSessionCookies(req: Request, res: Response, rawToken: string): void {
    const secure = this.secure(req);
    const maxAgeMs = this.sessions.absoluteMaxAgeMs();
    setSidCookie(res, rawToken, { secure, maxAgeMs });
    setCsrfCookie(res, createCsrfToken(this.config.deriveKey("csrf")), { secure, maxAgeMs });
  }

  private writeCsrfCookie(req: Request, res: Response): void {
    const secure = this.secure(req);
    setCsrfCookie(res, createCsrfToken(this.config.deriveKey("csrf")), {
      secure,
      maxAgeMs: this.sessions.absoluteMaxAgeMs(),
    });
  }

  private secure(req: Request): boolean {
    return cookieSecureFlag({
      isProduction: this.config.isProduction,
      requestSecure: req.secure,
    });
  }
}

function requestMeta(req: Request): SessionMeta {
  return {
    userAgent: req.headers["user-agent"],
    ip: req.ip,
  };
}
