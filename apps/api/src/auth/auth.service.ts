import { type AuthSession, type AuthTokens, ErrorCode } from "@app/contracts";
import { Injectable } from "@nestjs/common";
import * as argon2 from "argon2";

import { AppException } from "../common/errors/app.exception";
import { PrismaService } from "../prisma/prisma.service";

import { type LoginDto } from "./dto/login.dto";
import { type RegisterDto } from "./dto/register.dto";
import { type TokenMeta, TokenService } from "./token.service";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
  ) {}

  async register(dto: RegisterDto, meta: TokenMeta): Promise<AuthSession> {
    const email = dto.email.toLowerCase();

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new AppException(ErrorCode.AUTH_EMAIL_IN_USE, { detail: "Email already in use." });
    }

    const passwordHash = await argon2.hash(dto.password);
    const user = await this.prisma.user.create({
      data: {
        email,
        passwordHash,
        name: dto.name,
      },
    });

    const tokenBundle = await this.tokens.issueTokens(this.tokens.buildSubject(user), meta);
    return { user: toPublicUser(user), ...tokenBundle };
  }

  async login(dto: LoginDto, meta: TokenMeta): Promise<AuthSession> {
    const email = dto.email.toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user || !(await argon2.verify(user.passwordHash, dto.password))) {
      throw new AppException(ErrorCode.AUTH_INVALID_CREDENTIALS, {
        detail: "Invalid email or password.",
      });
    }

    const tokenBundle = await this.tokens.issueTokens(this.tokens.buildSubject(user), meta);
    return { user: toPublicUser(user), ...tokenBundle };
  }

  async refresh(rawToken: string, meta: TokenMeta): Promise<AuthTokens> {
    return this.tokens.rotate(rawToken, meta);
  }

  async logout(rawToken: string): Promise<void> {
    await this.tokens.revoke(rawToken);
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      throw new AppException(ErrorCode.USER_NOT_FOUND, { detail: "User no longer exists." });
    }

    return toPublicUser(user);
  }
}

/** Strips secrets (password hash) before returning a user over the wire. */
function toPublicUser<T extends { passwordHash: string }>(user: T) {
  const { passwordHash: _passwordHash, ...rest } = user;
  return rest;
}
