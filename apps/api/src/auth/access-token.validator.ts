import { type AuthUser, ErrorCode, userRoleSchema } from "@app/contracts";
import { Injectable } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";

import { AppException } from "../common/errors/app.exception";
import { AppConfigService } from "../config/app-config.service";

import { type JwtPayload } from "./auth.types";

/** Validates access tokens for HTTP and Socket.IO handshakes. */
@Injectable()
export class AccessTokenValidator {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
  ) {}

  async validate(token: string | undefined | null): Promise<AuthUser & { exp?: number }> {
    if (!token) {
      throw new AppException(ErrorCode.UNAUTHORIZED, { detail: "Missing access token." });
    }

    try {
      const payload = await this.jwt.verifyAsync<JwtPayload & { exp?: number }>(token, {
        secret: this.config.jwtAccessSecret,
      });
      return {
        userId: payload.sub,
        email: payload.email,
        role: userRoleSchema.parse(payload.role),
        exp: payload.exp,
      };
    } catch {
      throw new AppException(ErrorCode.UNAUTHORIZED, { detail: "Invalid or expired access token." });
    }
  }
}
