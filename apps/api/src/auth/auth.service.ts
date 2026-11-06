import { type Readable } from "node:stream";

import {
  type AuthSession,
  AVATAR_ALLOWED_MIME_TYPES,
  AVATAR_MAX_BYTE_SIZE,
  type AvatarSize,
  type ChangePasswordInput,
  ErrorCode,
  type NotificationPreferences,
  type PublicUser,
  type UpdateAvailabilityInput,
  type UpdatePreferencesInput,
  type UpdateProfileInput,
} from "@app/contracts";
import { Inject, Injectable, Optional, forwardRef } from "@nestjs/common";
import * as argon2 from "argon2";

import { AppException } from "../common/errors/app.exception";
import { type User } from "../generated/prisma/client";
import { ImageProcessService } from "../image-process/image-process.service";
import { UserPreferencesService } from "../preferences/user-preferences.service";
import { PrismaService } from "../prisma/prisma.service";
import { PresenceService } from "../realtime/presence.service";
import { STORAGE_SERVICE } from "../storage/storage.constants";
import { type StorageService } from "../storage/storage.types";

import { type LoginDto } from "./dto/login.dto";
import { type RegisterDto } from "./dto/register.dto";
import { type SessionMeta, SessionService } from "./session.service";

const AVATAR_MIME = new Set<string>(AVATAR_ALLOWED_MIME_TYPES);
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
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly imageProcess: ImageProcessService,
    @Optional() @Inject(STORAGE_SERVICE) private readonly storage: StorageService | undefined,
    private readonly preferences: UserPreferencesService,
    @Optional()
    @Inject(forwardRef(() => PresenceService))
    private readonly presence: PresenceService | undefined = undefined,
  ) {}

  async register(dto: RegisterDto, meta: SessionMeta): Promise<AuthSessionIssue> {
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

    const { rawToken } = await this.sessions.create(user.id, meta);
    return { session: { user: await this.present(user) }, rawToken };
  }

  async login(dto: LoginDto, meta: SessionMeta): Promise<AuthSessionIssue> {
    const email = dto.email.toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user || !(await argon2.verify(user.passwordHash, dto.password))) {
      throw new AppException(ErrorCode.AUTH_INVALID_CREDENTIALS, {
        detail: "Invalid email or password.",
      });
    }

    const { rawToken } = await this.sessions.create(user.id, meta);
    return { session: { user: await this.present(user) }, rawToken };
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

  async updatePreferences(userId: string, input: UpdatePreferencesInput) {
    await this.requireUser(userId);
    const preferences = await this.preferences.applyPatch(userId, input);
    const user = await this.requireUser(userId);
    return toPublicUser(user, preferences);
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

    if (!(await argon2.verify(user.passwordHash, input.currentPassword))) {
      throw new AppException(ErrorCode.AUTH_INVALID_CREDENTIALS, {
        detail: "Invalid email or password.",
      });
    }

    const passwordHash = await argon2.hash(input.newPassword);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });
    await this.sessions.revokeOthers(userId, sessionId);
  }

  async uploadAvatar(userId: string, file: UploadedAvatarPart | undefined) {
    const storage = this.requireStorage();
    this.assertAvatarPart(file);
    const part = file;

    const variants = await this.imageProcess.process(part.buffer, [...AVATAR_PROFILES]);
    const writtenKeys: string[] = [];

    try {
      for (const variant of variants) {
        const key = avatarStorageKey(userId, variant.name as AvatarSize);
        await storage.putObject({
          key,
          body: variant.buffer,
          contentType: variant.mimeType,
          contentLength: variant.byteSize,
        });
        writtenKeys.push(key);
      }
    } catch (error) {
      await Promise.all(writtenKeys.map((key) => storage.deleteObject(key).catch(() => undefined)));
      throw error;
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { avatarUpdatedAt: new Date() },
    });
    return this.present(user);
  }

  async getAvatar(userId: string, size: AvatarSize): Promise<AvatarContentResult> {
    const storage = this.requireStorage();
    const user = await this.requireUser(userId);
    if (user.avatarUpdatedAt === null) {
      throw this.avatarNotFound();
    }

    const key = avatarStorageKey(userId, size);
    try {
      const object = await storage.getObject(key);
      return {
        body: object.body,
        contentType: "image/webp",
        byteSize: object.metadata.size,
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
    const storage = this.requireStorage();
    const user = await this.requireUser(userId);
    if (user.avatarUpdatedAt === null) {
      throw this.avatarNotFound();
    }

    await Promise.all(
      AVATAR_PROFILES.map((size) =>
        storage.deleteObject(avatarStorageKey(userId, size)).catch(() => undefined),
      ),
    );
    await this.prisma.user.update({
      where: { id: userId },
      data: { avatarUpdatedAt: null },
    });
  }

  private async requireUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppException(ErrorCode.USER_NOT_FOUND, { detail: "User no longer exists." });
    }
    return user;
  }

  private requireStorage(): StorageService {
    if (!this.storage) {
      throw new AppException(ErrorCode.NOT_FOUND, { detail: "Avatar storage is not available." });
    }
    return this.storage;
  }

  private assertAvatarPart(
    file: UploadedAvatarPart | undefined,
  ): asserts file is UploadedAvatarPart {
    if (!file) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "A file part is required.",
      });
    }
    if (file.size > AVATAR_MAX_BYTE_SIZE) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "Avatar exceeds the maximum size of 5242880 bytes.",
      });
    }
    if (!AVATAR_MIME.has(file.mimetype)) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "Avatar MIME type is not allowed.",
      });
    }
  }

  private avatarNotFound(): AppException {
    return new AppException(ErrorCode.AVATAR_NOT_FOUND, { detail: "Avatar not found." });
  }

  private async present(user: User): Promise<PublicUser> {
    return toPublicUser(user, await this.preferences.resolve(user.id));
  }
}

/** Explicit public fields plus the resolved preferences bag. Never rest-spreads the row. */
function toPublicUser(user: User, preferences: NotificationPreferences): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    emailVerified: user.emailVerified,
    avatarUpdatedAt: user.avatarUpdatedAt,
    availability: user.availability,
    preferences,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function avatarStorageKey(userId: string, size: AvatarSize): string {
  return `users/${userId}/avatar-${size}.webp`;
}
