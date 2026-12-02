import { createHash, randomBytes } from "node:crypto";

import { type AuthUser, ErrorCode, userRoleSchema } from "@abinest/contracts";
import { Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { PrismaService } from "../prisma/prisma.service";
import { SystemSettingsService } from "../system-settings/system-settings.service";

import { isEmailVerificationRequired } from "./email-verification";
import { isPasswordExpired } from "./password-expiry";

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
  passwordExpired: boolean;
  emailVerificationPending: boolean;
}

export interface AuthenticateOptions {
  /** When false, validate without extending idleExpiresAt (socket re-check). Default true. */
  slideIdle?: boolean;
}

type SessionDisconnectHook = (sessionIds: string[]) => void | Promise<void>;

/**
 * Issues and validates opaque browser sessions stored as SHA-256 hashes.
 * The raw id is only ever placed on the HttpOnly `sid` cookie.
 */
@Injectable()
export class SessionService {
  private disconnectHook: SessionDisconnectHook | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SystemSettingsService,
  ) {}

  /** Realtime binds this so revoke can drop open sockets without a module cycle. */
  onSessionsRevoked(hook: SessionDisconnectHook): void {
    this.disconnectHook = hook;
  }

  async create(
    userId: string,
    meta: SessionMeta,
  ): Promise<{ rawToken: string; sessionId: string }> {
    const rawToken = randomBytes(48).toString("base64url");
    const now = Date.now();
    const { sessionTtlDays, sessionIdleHours } = this.settings.get("security");
    const expiresAt = new Date(now + sessionTtlDays * DAY_IN_MS);
    const idleExpiresAt = new Date(
      Math.min(now + sessionIdleHours * HOUR_IN_MS, expiresAt.getTime()),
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
   * Resolves a raw sid cookie to the caller. By default slides idle expiry without
   * exceeding the absolute `expiresAt`. Pass `{ slideIdle: false }` for periodic
   * socket re-checks so a quiet tab cannot keep the session alive forever.
   */
  async authenticate(
    rawToken: string | undefined | null,
    options: AuthenticateOptions = {},
  ): Promise<AuthenticatedSession> {
    const slideIdle = options.slideIdle !== false;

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

    if (existing.user.role === "BOT") {
      throw new AppException(ErrorCode.UNAUTHORIZED, { detail: "Invalid session." });
    }

    if (slideIdle) {
      const nextIdle = new Date(
        Math.min(
          now + this.settings.get("security").sessionIdleHours * HOUR_IN_MS,
          existing.expiresAt.getTime(),
        ),
      );
      await this.prisma.session.update({
        where: { id: existing.id },
        data: { idleExpiresAt: nextIdle },
      });
    }

    return {
      sessionId: existing.id,
      userId: existing.user.id,
      email: existing.user.email,
      role: userRoleSchema.parse(existing.user.role),
      passwordExpired: isPasswordExpired(
        existing.user.passwordChangedAt,
        this.settings.get("security").passwordExpiryDays,
      ),
      emailVerificationPending:
        !existing.user.emailVerified && isEmailVerificationRequired(this.settings),
    };
  }

  async revoke(rawToken: string | undefined | null): Promise<void> {
    if (!rawToken) {
      return;
    }

    const tokenHash = this.hash(rawToken);
    const existing = await this.prisma.session.findUnique({
      where: { tokenHash },
      select: { id: true, revokedAt: true },
    });
    if (!existing || existing.revokedAt) {
      return;
    }

    await this.prisma.session.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.emitRevoked([existing.id]);
  }

  /** Revokes every active session for the user except `keepSessionId`. */
  async revokeOthers(userId: string, keepSessionId: string): Promise<void> {
    await this.revokeActive(userId, keepSessionId);
  }

  async revokeAll(userId: string): Promise<void> {
    await this.revokeActive(userId);
  }

  private async revokeActive(userId: string, exceptSessionId?: string): Promise<void> {
    const rows = await this.prisma.session.findMany({
      where: {
        userId,
        ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
        revokedAt: null,
      },
      select: { id: true },
    });
    if (rows.length === 0) {
      return;
    }

    const ids = rows.map((row) => row.id);
    await this.prisma.session.updateMany({
      where: { id: { in: ids }, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.emitRevoked(ids);
  }

  absoluteMaxAgeMs(): number {
    return this.settings.get("security").sessionTtlDays * DAY_IN_MS;
  }

  private async emitRevoked(sessionIds: string[]): Promise<void> {
    if (!this.disconnectHook || sessionIds.length === 0) {
      return;
    }
    await this.disconnectHook(sessionIds);
  }

  private hash(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }
}
