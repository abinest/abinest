import { createHash, randomBytes } from "node:crypto";

import { type AuthUser, ErrorCode, userRoleSchema } from "@app/contracts";
import { Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { AppConfigService } from "../config/app-config.service";
import { PrismaService } from "../prisma/prisma.service";

/** Server-only request metadata captured when a session is created. */
export interface SessionMeta {
  userAgent?: string;
  ip?: string;
}

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const HOUR_IN_MS = 60 * 60 * 1000;

/** Authenticated session after a successful cookie lookup. */
export interface AuthenticatedSession extends AuthUser {
  sessionId: string;
}

/**
 * Issues and validates opaque browser sessions stored as SHA-256 hashes.
 * The raw id is only ever placed on the HttpOnly `sid` cookie.
 */
@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  async create(userId: string, meta: SessionMeta): Promise<{ rawToken: string; sessionId: string }> {
    const rawToken = randomBytes(48).toString("base64url");
    const now = Date.now();
    const expiresAt = new Date(now + this.config.sessionTtlDays * DAY_IN_MS);
    const idleExpiresAt = new Date(
      Math.min(now + this.config.sessionIdleHours * HOUR_IN_MS, expiresAt.getTime()),
    );

    const row = await this.prisma.session.create({
      data: {
        tokenHash: this.hash(rawToken),
        userId,
        expiresAt,
        idleExpiresAt,
        userAgent: meta.userAgent,
        ip: meta.ip,
      },
    });

    return { rawToken, sessionId: row.id };
  }

  /**
   * Resolves a raw sid cookie to the caller. Slides idle expiry without
   * exceeding the absolute `expiresAt`.
   */
  async authenticate(rawToken: string | undefined | null): Promise<AuthenticatedSession> {
    if (!rawToken) {
      throw new AppException(ErrorCode.UNAUTHORIZED, { detail: "Missing session cookie." });
    }

    const existing = await this.prisma.session.findUnique({
      where: { tokenHash: this.hash(rawToken) },
      include: { user: true },
    });

    if (!existing) {
      throw new AppException(ErrorCode.UNAUTHORIZED, { detail: "Invalid session." });
    }

    if (existing.revokedAt) {
      throw new AppException(ErrorCode.UNAUTHORIZED, { detail: "Session revoked." });
    }

    const now = Date.now();
    if (existing.expiresAt.getTime() < now || existing.idleExpiresAt.getTime() < now) {
      throw new AppException(ErrorCode.UNAUTHORIZED, { detail: "Session expired." });
    }

    const nextIdle = new Date(
      Math.min(now + this.config.sessionIdleHours * HOUR_IN_MS, existing.expiresAt.getTime()),
    );
    await this.prisma.session.update({
      where: { id: existing.id },
      data: { idleExpiresAt: nextIdle },
    });

    return {
      sessionId: existing.id,
      userId: existing.user.id,
      email: existing.user.email,
      role: userRoleSchema.parse(existing.user.role),
    };
  }

  async revoke(rawToken: string | undefined | null): Promise<void> {
    if (!rawToken) {
      return;
    }

    await this.prisma.session.updateMany({
      where: { tokenHash: this.hash(rawToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Revokes every active session for the user except `keepSessionId`. */
  async revokeOthers(userId: string, keepSessionId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: {
        userId,
        id: { not: keepSessionId },
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
  }

  absoluteMaxAgeMs(): number {
    return this.config.sessionTtlDays * DAY_IN_MS;
  }

  private hash(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }
}
