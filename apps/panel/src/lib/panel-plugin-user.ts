import type { PublicUser } from "@abinest/contracts";
import type { PanelPluginRuntimeCtx, PanelUser } from "@abinest/plugin-sdk-panel";

import { usersApi } from "@/api/users.api";

export function toPanelUser(user: PublicUser | null): PanelUser | null {
  if (!user) {
    return null;
  }
  const { id, email, name = null, avatarUpdatedAt = null, role } = user;
  return {
    id,
    email,
    name,
    avatarUpdatedAt:
      avatarUpdatedAt instanceof Date ? avatarUpdatedAt.toISOString() : avatarUpdatedAt,
    role,
  };
}

export const pluginAvatarUrl: PanelPluginRuntimeCtx["avatarUrl"] = (user, size) =>
  user.avatarUpdatedAt ? usersApi.avatarUrl(user.id, size, user.avatarUpdatedAt) : null;
