import {
  type AdminUser,
  type AdminUserListPage,
  type AvatarSize,
  type UpdateAdminUserInput,
  type UserRole,
  adminUserListPageSchema,
  adminUserSchema,
} from "@abinest/contracts";

import { API_BASE_URL, http } from "./http";

export interface ListUsersParams {
  limit?: number;
  cursor?: string;
  role?: UserRole;
  email?: string;
  sort?: string;
}

/** Admin user-management endpoints. Responses are checked against the shared contracts. */
export const usersApi = {
  async list(params: ListUsersParams = {}): Promise<AdminUserListPage> {
    const query: Record<string, string | number> = {};
    if (params.limit !== undefined) {
      query.limit = params.limit;
    }
    if (params.cursor) {
      query.cursor = params.cursor;
    }
    if (params.sort) {
      query.sort = params.sort;
    }
    if (params.role) {
      query["filter[role]"] = params.role;
    }
    if (params.email) {
      query["filter[email]"] = params.email;
    }

    const { data } = await http.get<unknown>("/users", { params: query });
    return adminUserListPageSchema.parse(data);
  },

  async get(id: string): Promise<AdminUser> {
    const { data } = await http.get<unknown>(`/users/${encodeURIComponent(id)}`);
    return adminUserSchema.parse(data);
  },

  async update(id: string, input: UpdateAdminUserInput): Promise<AdminUser> {
    const { data } = await http.patch<unknown>(`/users/${encodeURIComponent(id)}`, input);
    return adminUserSchema.parse(data);
  },

  async verifyEmail(id: string): Promise<AdminUser> {
    const { data } = await http.post<unknown>(`/users/${encodeURIComponent(id)}/verify-email`);
    return adminUserSchema.parse(data);
  },

  /**
   * Same-origin avatar URL for `<img>` / `NAvatar` `:src`.
   * Session cookie authenticates the GET; `v` cache-busts after replace.
   */
  avatarUrl(userId: string, size: AvatarSize, avatarUpdatedAt: string | Date): string {
    const version =
      avatarUpdatedAt instanceof Date ? avatarUpdatedAt.toISOString() : avatarUpdatedAt;
    const params = new URLSearchParams({
      size,
      v: version,
    });
    return `${API_BASE_URL}/users/${encodeURIComponent(userId)}/avatar?${params.toString()}`;
  },
};
