import { createHash, randomBytes } from "node:crypto";

import { type AuthTokens, ErrorCode, userRoleSchema } from "@app/contracts";
import { Injectable } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";

import { AppException } from "../common/errors/app.exception";
import { AppConfigService } from "../config/app-config.service";
import { PrismaService } from "../prisma/prisma.service";

import { type JwtPayload, type TokenSubject } from "./auth.types";

/** Server-only request metadata captured for issued refresh tokens. */
export interface TokenMeta {
  userAgent?: string;
  ip?: string;
}

const DAY_IN_MS = 24 * 60 * 60 * 1000;

/**
 * Issues short-lived JWT access tokens and opaque, rotating refresh tokens.
 * Access tokens carry user identity + platform role as signed claims.
 */
@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  async issueTokens(subject: TokenSubject, meta: TokenMeta, family?: string): Promise<AuthTokens> {
    const payload: JwtPayload = {
      sub: subject.userId,
      email: subject.email,
      role: subject.role,
    };
    const accessToken = await this.jwt.signAsync(payload);
    const refreshToken = await this.createRefreshToken(subject.userId, meta, family);

    return { accessToken, refreshToken };
  }

  async rotate(rawToken: string, meta: TokenMeta): Promise<AuthTokens> {
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: this.hash(rawToken) },
      include: { user: true },
    });

    if (!existing) {
      throw new AppException(ErrorCode.AUTH_INVALID_REFRESH_TOKEN, {
        detail: "Invalid refresh token.",
      });
    }

    // A revoked token being presented again means the family is compromised.
    if (existing.revokedAt) {
      await this.revokeFamily(existing.family);
      throw new AppException(ErrorCode.AUTH_REFRESH_TOKEN_REUSED, {
        detail: "Refresh token reuse detected.",
      });
    }

    if (existing.expiresAt.getTime() < Date.now()) {
      throw new AppException(ErrorCode.AUTH_REFRESH_TOKEN_EXPIRED, {
        detail: "Refresh token expired.",
      });
    }

    await this.prisma.refreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    });

    const subject = await this.resolveSubject(existing.userId);
    return this.issueTokens(subject, meta, existing.family);
  }

  async revoke(rawToken: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: this.hash(rawToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Builds token subject claims from DB (refresh path). */
  async resolveSubject(userId: string): Promise<TokenSubject> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      throw new AppException(ErrorCode.USER_NOT_FOUND, { detail: "User no longer exists." });
    }

    return this.buildSubject(user);
  }

  /** Maps an already-loaded user into JWT subject claims. */
  buildSubject(user: { id: string; email: string; role: string }): TokenSubject {
    return {
      userId: user.id,
      email: user.email,
      role: userRoleSchema.parse(user.role),
    };
  }

  private async createRefreshToken(
    userId: string,
    meta: TokenMeta,
    family?: string,
  ): Promise<string> {
    const raw = randomBytes(48).toString("base64url");
    const expiresAt = new Date(Date.now() + this.config.refreshTokenTtlDays * DAY_IN_MS);

    await this.prisma.refreshToken.create({
      data: {
        tokenHash: this.hash(raw),
        userId,
        family: family ?? randomBytes(16).toString("hex"),
        expiresAt,
        userAgent: meta.userAgent,
        ip: meta.ip,
      },
    });

    return raw;
  }

  private async revokeFamily(family: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { family, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private hash(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }
}
