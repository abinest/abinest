import { type Readable } from "node:stream";

import {
  type AuthSession,
  type AvatarSize,
  type ChangePasswordInput,
  type ConfirmPasswordResetInput,
  ErrorCode,
  evaluatePasswordPolicy,
  type JoinTokenDuration,
  PASSWORD_HISTORY_MAX,
  type PasswordViolation,
  type PublicUser,
  securityPasswordComplexity,
  type UpdateAvailabilityInput,
  type UpdateProfileInput,
  userRoleSchema,
} from "@abinest/contracts";
import { Inject, Injectable, Logger, Optional, forwardRef } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { type Prisma, type User } from "../generated/prisma/client";
import { ImageProcessService } from "../image-process/image-process.service";
import { PrismaService } from "../prisma/prisma.service";
import { joinTokenStatus } from "../projects/join-token";
import { type AuthAttempt, AuthThrottle } from "../rate-limit/auth-throttle.service";
import { PresenceService } from "../realtime/presence.service";
import { STORAGE_SERVICE } from "../storage/storage.constants";
import { type StorageService } from "../storage/storage.types";
import { SystemSettingsService } from "../system-settings/system-settings.service";

import { type LoginDto } from "./dto/login.dto";
import { type RegisterDto } from "./dto/register.dto";
import { EmailCodeService } from "./email-code.service";
import { isEmailVerificationRequired } from "./email-verification";
import { passwordExpiresAt } from "./password-expiry";
import { PasswordHasher } from "./password-hasher.service";
import { type SessionMeta, SessionService } from "./session.service";

const AVATAR_PROFILES = ["thumb", "sm"] as const satisfies readonly AvatarSize[];

export interface UploadedAvatarPart {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

export interface AvatarContentResult {
  body: Readable;
  contentType: string;
  byteSize: number;
  /** Private browser cache; URL cache-busts via avatarUpdatedAt. */
  cacheControl: string;
  /** Weak ETag derived from avatarUpdatedAt for conditional GETs. */
  etag: string;
}

/** Login/register result: public user plus the raw sid for Set-Cookie. */
export interface AuthSessionIssue {
  session: AuthSession;
  rawToken: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly imageProcess: ImageProcessService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    private readonly settings: SystemSettingsService,
    private readonly emailCodes: EmailCodeService,
    private readonly passwords: PasswordHasher,
    private readonly throttle: AuthThrottle,
    @Optional()
    @Inject(forwardRef(() => PresenceService))
    private readonly presence: PresenceService | undefined = undefined,
  ) {}

  async register(dto: RegisterDto, meta: SessionMeta): Promise<AuthSessionIssue> {
    const email = dto.email.toLowerCase();
    // Must stay ahead of the email lookup, so a rejected visitor cannot probe for accounts.
    await this.assertRegistrationAllowed(email, dto.joinToken);

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new AppException(ErrorCode.AUTH_EMAIL_IN_USE, { detail: "Email already in use." });
    }

    this.assertPasswordPolicy(
      "password",
      evaluatePasswordPolicy(securityPasswordComplexity(this.security()), dto.password),
    );

    const attempt = await this.throttle.reserveRegistration(meta.ip);
    const verificationRequired = isEmailVerificationRequired(this.settings);
    const passwordHash = await this.releaseOnFailure(attempt, this.passwords.hash(dto.password));
    const user = await this.prisma.user.create({
      data: {
        email,
        passwordHash,
        name: dto.name,
        emailVerified: !verificationRequired,
        passwordHistories: { create: { passwordHash } },
      },
    });

    const { rawToken } = await this.sessions.create(user.id, meta);
    if (verificationRequired) {
      await this.sendRegistrationCode(user.id);
    }
    return { session: { user: this.present(user) }, rawToken };
  }

  async login(dto: LoginDto, meta: SessionMeta): Promise<AuthSessionIssue> {
    const email = dto.email.toLowerCase();
    const attempt = await this.throttle.reserveSignIn(email, meta.ip);
    const user = await this.prisma.user.findUnique({ where: { email } });
    const verified =
      user && user.role !== "BOT"
        ? await this.releaseOnFailure(
            attempt,
            this.passwords.verify(user.passwordHash, dto.password),
          )
        : false;

    if (!user || !verified) {
      throw new AppException(ErrorCode.AUTH_INVALID_CREDENTIALS, {
        detail: "Invalid email or password.",
      });
    }

    await attempt.succeed();
    const { rawToken } = await this.sessions.create(user.id, meta);
    return { session: { user: this.present(user) }, rawToken };
  }

  async confirmEmailVerification(userId: string, code: string): Promise<PublicUser> {
    const user = await this.requireUser(userId);
    this.assertVerificationPending(user);
    const attempt = await this.throttle.reserveEmailVerification(userId);

    if (!(await this.emailCodes.check(userId, "EMAIL_VERIFICATION", code))) {
      throw this.invalidEmailCode();
    }
    const verified = await this.prisma.$transaction(async (tx) => {
      if (!(await this.emailCodes.consume(userId, "EMAIL_VERIFICATION", code, tx))) {
        throw this.invalidEmailCode();
      }
      return tx.user.update({ where: { id: userId }, data: { emailVerified: true } });
    });
    await attempt.succeed();
    return this.present(verified);
  }

  async resendEmailVerification(userId: string): Promise<void> {
    this.assertVerificationPending(await this.requireUser(userId));
    await this.emailCodes.issue(userId, "EMAIL_VERIFICATION");
  }

  async logout(rawToken: string | undefined): Promise<void> {
    await this.sessions.revoke(rawToken);
  }

  async me(userId: string) {
    return this.present(await this.requireUser(userId));
  }

  async updateProfile(userId: string, input: UpdateProfileInput) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { name: input.name },
    });
    return this.present(user);
  }

  async updateAvailability(userId: string, input: UpdateAvailabilityInput) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { availability: input.availability },
    });
    await this.presence?.afterAvailabilityChange(userId, input.availability);
    return this.present(user);
  }

  async changePassword(
    userId: string,
    sessionId: string,
    input: ChangePasswordInput,
  ): Promise<void> {
    if (!sessionId) {
      throw new AppException(ErrorCode.UNAUTHORIZED, { detail: "Missing session." });
    }

    const user = await this.requireUser(userId);
    const attempt = await this.throttle.reservePasswordChange(userId);
    const verified = await this.releaseOnFailure(
      attempt,
      this.passwords.verify(user.passwordHash, input.currentPassword),
    );

    if (!verified) {
      throw new AppException(ErrorCode.AUTH_INVALID_CREDENTIALS, {
        detail: "Invalid email or password.",
      });
    }
    await attempt.succeed();

    await this.assertPasswordAllowed(userId, input.newPassword);

    const passwordHash = await this.passwords.hash(input.newPassword);
    await this.prisma.$transaction((tx) => this.writePassword(tx, userId, passwordHash));
    await this.sessions.revokeOthers(userId, sessionId);
  }

  async requestPasswordReset(email: string): Promise<void> {
    this.assertMailEnabled();
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      select: { id: true, role: true },
    });
    if (!user || user.role === "BOT") {
      return;
    }
    void this.emailCodes.issue(user.id, "PASSWORD_RESET").catch((error: unknown) => {
      this.logIssueFailure("Password reset code", error);
    });
  }

  async confirmPasswordReset(input: ConfirmPasswordResetInput): Promise<void> {
    this.assertMailEnabled();
    const attempt = await this.throttle.reservePasswordReset(input.email);
    const user = await this.prisma.user.findUnique({
      where: { email: input.email.toLowerCase() },
      select: { id: true, role: true },
    });
    if (
      !user ||
      user.role === "BOT" ||
      !(await this.emailCodes.check(user.id, "PASSWORD_RESET", input.code))
    ) {
      throw this.invalidEmailCode();
    }
    await this.assertPasswordAllowed(user.id, input.newPassword);

    const passwordHash = await this.passwords.hash(input.newPassword);
    await this.prisma.$transaction(async (tx) => {
      if (!(await this.emailCodes.consume(user.id, "PASSWORD_RESET", input.code, tx))) {
        throw this.invalidEmailCode();
      }
      await this.writePassword(tx, user.id, passwordHash, { emailVerified: true });
    });
    await attempt.succeed();
    await this.sessions.revokeAll(user.id);
  }

  async uploadAvatar(userId: string, file: UploadedAvatarPart | undefined) {
    this.assertAvatarPart(file);
    const part = file;

    const variants = await this.imageProcess.process(part.buffer, [...AVATAR_PROFILES]);
    const writtenKeys: string[] = [];

    try {
      for (const variant of variants) {
        const key = avatarStorageKey(userId, variant.name as AvatarSize);
        await this.storage.putObject({
          key,
          body: variant.buffer,
          contentType: variant.mimeType,
          contentLength: variant.byteSize,
        });
        writtenKeys.push(key);
      }
    } catch (error) {
      await Promise.all(
        writtenKeys.map((key) => this.storage.deleteObject(key).catch(() => undefined)),
      );
      throw error;
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { avatarUpdatedAt: new Date() },
    });
    return this.present(user);
  }

  async getAvatar(userId: string, size: AvatarSize): Promise<AvatarContentResult> {
    const user = await this.requireUser(userId);
    if (user.avatarUpdatedAt === null) {
      throw this.avatarNotFound();
    }

    const key = avatarStorageKey(userId, size);
    try {
      const object = await this.storage.getObject(key);
      return {
        body: object.body,
        contentType: "image/webp",
        byteSize: object.size,
        // Session cookie auth allows <img src>; version query invalidates on replace.
        cacheControl: "private, max-age=31536000, immutable",
        etag: `"${user.avatarUpdatedAt.toISOString()}"`,
      };
    } catch (error) {
      if (error instanceof AppException && error.code === ErrorCode.STORAGE_OBJECT_NOT_FOUND) {
        throw this.avatarNotFound();
      }
      throw error;
    }
  }

  /**
   * Same bytes as getAvatar, but unknown users map to AVATAR_NOT_FOUND so
   * existence is not distinguishable from a missing avatar on public reads.
   */
  async getUserAvatar(userId: string, size: AvatarSize): Promise<AvatarContentResult> {
    try {
      return await this.getAvatar(userId, size);
    } catch (error) {
      if (error instanceof AppException && error.code === ErrorCode.USER_NOT_FOUND) {
        throw this.avatarNotFound();
      }
      throw error;
    }
  }

  async deleteAvatar(userId: string): Promise<void> {
    const user = await this.requireUser(userId);
    if (user.avatarUpdatedAt === null) {
      throw this.avatarNotFound();
    }

    await Promise.all(
      AVATAR_PROFILES.map((size) =>
        this.storage.deleteObject(avatarStorageKey(userId, size)).catch(() => undefined),
      ),
    );
    await this.prisma.user.update({
      where: { id: userId },
      data: { avatarUpdatedAt: null },
    });
  }

  private async assertRegistrationAllowed(
    email: string,
    joinToken: string | undefined,
  ): Promise<void> {
    const { registration, allowedEmailDomains, maxJoinLinkDuration } = this.settings.get("access");

    if (registration === "closed") {
      throw new AppException(ErrorCode.REGISTRATION_CLOSED, { detail: "Registration is closed." });
    }
    if (registration === "invitation") {
      await this.assertInvitation(joinToken, maxJoinLinkDuration);
    }
    const domain = email.slice(email.lastIndexOf("@") + 1);
    if (allowedEmailDomains && !allowedEmailDomains.includes(domain)) {
      throw new AppException(ErrorCode.EMAIL_DOMAIN_NOT_ALLOWED, {
        detail: "This email domain cannot register.",
      });
    }
  }

  private async assertInvitation(
    joinToken: string | undefined,
    maxJoinLinkDuration: JoinTokenDuration,
  ): Promise<void> {
    if (!joinToken) {
      throw new AppException(ErrorCode.REGISTRATION_INVITE_REQUIRED, {
        detail: "An invitation is required to register.",
      });
    }
    const row = await this.prisma.joinToken.findUnique({ where: { token: joinToken } });
    if (!row) {
      throw new AppException(ErrorCode.JOIN_TOKEN_NOT_FOUND, { detail: "Join token not found." });
    }
    if (joinTokenStatus(row, new Date(), maxJoinLinkDuration) !== "active") {
      throw new AppException(ErrorCode.JOIN_TOKEN_INACTIVE, {
        detail: "Join token is not active.",
      });
    }
  }

  /** A hasher call that fails, on a full queue too, checked nothing, so it costs no attempt. */
  private async releaseOnFailure<T>(attempt: AuthAttempt, hashing: Promise<T>): Promise<T> {
    try {
      return await hashing;
    } catch (error) {
      await attempt.release();
      throw error;
    }
  }

  private security() {
    return this.settings.get("security");
  }

  private assertPasswordPolicy(field: string, violations: PasswordViolation[]): void {
    if (violations.length === 0) {
      return;
    }
    throw new AppException(ErrorCode.PASSWORD_POLICY_VIOLATION, {
      detail: "The password does not meet the password policy.",
      errors: violations.map((rule) => ({ path: field, message: rule })),
    });
  }

  private async matchesHistory(
    userId: string,
    password: string,
    historyCount: number,
  ): Promise<boolean> {
    if (historyCount === 0) {
      return false;
    }
    const recent = await this.prisma.passwordHistory.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: historyCount,
      select: { passwordHash: true },
    });
    for (const row of recent) {
      if (await this.passwords.verify(row.passwordHash, password)) {
        return true;
      }
    }
    return false;
  }

  private async requireUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppException(ErrorCode.USER_NOT_FOUND, { detail: "User no longer exists." });
    }
    return user;
  }

  private assertAvatarPart(
    file: UploadedAvatarPart | undefined,
  ): asserts file is UploadedAvatarPart {
    if (!file) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "A file part is required.",
      });
    }
  }

  private avatarNotFound(): AppException {
    return new AppException(ErrorCode.AVATAR_NOT_FOUND, { detail: "Avatar not found." });
  }

  private assertMailEnabled(): void {
    if (!this.settings.get("mail").enabled) {
      throw new AppException(ErrorCode.MAIL_DISABLED, {
        detail: "Mail is disabled in the system settings.",
      });
    }
  }

  private async assertPasswordAllowed(userId: string, password: string): Promise<void> {
    const security = this.security();
    const violations: PasswordViolation[] = evaluatePasswordPolicy(
      securityPasswordComplexity(security),
      password,
    );
    if (await this.matchesHistory(userId, password, security.passwordHistoryCount)) {
      violations.push("history");
    }
    this.assertPasswordPolicy("newPassword", violations);
  }

  private async writePassword(
    tx: Prisma.TransactionClient,
    userId: string,
    passwordHash: string,
    extra: Prisma.UserUpdateInput = {},
  ): Promise<void> {
    await tx.user.update({
      where: { id: userId },
      data: { ...extra, passwordHash, passwordChangedAt: new Date() },
    });
    await tx.passwordHistory.create({ data: { userId, passwordHash } });
    const stale = await tx.passwordHistory.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: PASSWORD_HISTORY_MAX,
      select: { id: true },
    });
    if (stale.length > 0) {
      await tx.passwordHistory.deleteMany({ where: { id: { in: stale.map((row) => row.id) } } });
    }
  }

  private logIssueFailure(what: string, error: unknown): void {
    if (error instanceof AppException && error.code === ErrorCode.RATE_LIMITED) {
      return;
    }
    this.logger.warn(
      `${what} was not sent: ${error instanceof Error ? error.message : "unknown error"}`,
    );
  }

  private assertVerificationPending(user: User): void {
    if (user.emailVerified || !isEmailVerificationRequired(this.settings)) {
      throw new AppException(ErrorCode.EMAIL_VERIFICATION_NOT_REQUIRED, {
        detail: "Email verification is not required.",
      });
    }
  }

  private invalidEmailCode(): AppException {
    return new AppException(ErrorCode.EMAIL_CODE_INVALID, {
      detail: "The code is wrong or has expired.",
    });
  }

  private async sendRegistrationCode(userId: string): Promise<void> {
    try {
      await this.emailCodes.issue(userId, "EMAIL_VERIFICATION");
    } catch (error) {
      this.logIssueFailure("Verification code", error);
    }
  }

  private present(user: User): PublicUser {
    return toPublicUser(
      user,
      passwordExpiresAt(user.passwordChangedAt, this.security().passwordExpiryDays),
      !user.emailVerified && isEmailVerificationRequired(this.settings),
    );
  }
}

/** Explicit public fields. Never rest-spreads the row. */
function toPublicUser(
  user: User,
  expiresAt: Date | null,
  emailVerificationPending: boolean,
): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: userRoleSchema.parse(user.role),
    emailVerified: user.emailVerified,
    emailVerificationPending,
    avatarUpdatedAt: user.avatarUpdatedAt,
    availability: user.availability,
    passwordExpiresAt: expiresAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function avatarStorageKey(userId: string, size: AvatarSize): string {
  return `users/${userId}/avatar-${size}.webp`;
}
