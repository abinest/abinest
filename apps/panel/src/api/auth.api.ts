import {
  type AuthSession,
  type AvatarSize,
  type ChangePasswordInput,
  type ConfirmPasswordResetInput,
  type LoginInput,
  type PublicUser,
  type RegisterInput,
  type RequestPasswordResetInput,
  type UpdateAvailabilityInput,
  type UpdateProfileInput,
  authSessionSchema,
  publicUserSchema,
} from "@abinest/contracts";

import { API_BASE_URL, http } from "./http";

/**
 * Typed auth endpoints. Responses are validated against the shared contracts so
 * the client never trusts an unverified server shape. Credentials are cookies only.
 */
export const authApi = {
  async ensureCsrf(): Promise<void> {
    await http.get("/auth/csrf");
  },

  async login(input: LoginInput): Promise<AuthSession> {
    const { data } = await http.post<unknown>("/auth/login", input);
    return authSessionSchema.parse(data);
  },

  async register(input: RegisterInput): Promise<AuthSession> {
    const { data } = await http.post<unknown>("/auth/register", input);
    return authSessionSchema.parse(data);
  },

  async logout(): Promise<void> {
    await http.post("/auth/logout");
  },

  async me(): Promise<PublicUser> {
    const { data } = await http.get<unknown>("/auth/me");
    return publicUserSchema.parse(data);
  },

  async updateProfile(input: UpdateProfileInput): Promise<PublicUser> {
    const { data } = await http.patch<unknown>("/auth/me", input);
    return publicUserSchema.parse(data);
  },

  async updateAvailability(input: UpdateAvailabilityInput): Promise<PublicUser> {
    const { data } = await http.patch<unknown>("/auth/me/status", input);
    return publicUserSchema.parse(data);
  },

  async changePassword(input: ChangePasswordInput): Promise<void> {
    await http.post("/auth/password/change", input);
  },

  async requestPasswordReset(input: RequestPasswordResetInput): Promise<void> {
    await http.post("/auth/password/reset/request", input);
  },

  async confirmPasswordReset(input: ConfirmPasswordResetInput): Promise<void> {
    await http.post("/auth/password/reset/confirm", input);
  },

  async uploadAvatar(file: File): Promise<PublicUser> {
    const body = new FormData();
    body.append("file", file);
    const { data } = await http.post<unknown>("/auth/me/avatar", body);
    return publicUserSchema.parse(data);
  },

  /**
   * Same-origin avatar URL for `<img>` / `NAvatar` `:src`.
   * Session cookie authenticates the GET; `v` cache-busts after upload/replace.
   */
  avatarUrl(size: AvatarSize, avatarUpdatedAt: string | Date): string {
    const version =
      avatarUpdatedAt instanceof Date ? avatarUpdatedAt.toISOString() : avatarUpdatedAt;
    const params = new URLSearchParams({
      size,
      v: version,
    });
    return `${API_BASE_URL}/auth/me/avatar?${params.toString()}`;
  },

  async deleteAvatar(): Promise<void> {
    await http.delete("/auth/me/avatar");
  },
};
