import {
  type CreateWorkspaceInput,
  type CreateWorkspaceRoomInput,
  type ReorderWorkspaceRoomsInput,
  type ReorderWorkspacesInput,
  type UpdateWorkspaceInput,
  type UpdateWorkspaceRoomInput,
  type Workspace,
  type WorkspaceRoom,
  workspaceRoomSchema,
  workspaceSchema,
} from "@app/contracts";

import { http } from "./http";

/** Workspace write endpoints. Responses are checked against the shared contracts. */
export const workspacesApi = {
  async create(projectSlug: string, input: CreateWorkspaceInput): Promise<Workspace> {
    const { data } = await http.post<unknown>(
      `/projects/${encodeURIComponent(projectSlug)}/workspaces`,
      input,
    );
    return workspaceSchema.parse(data);
  },

  async update(
    projectSlug: string,
    workspaceSlug: string,
    input: UpdateWorkspaceInput,
  ): Promise<Workspace> {
    const { data } = await http.patch<unknown>(
      `/projects/${encodeURIComponent(projectSlug)}/workspaces/${encodeURIComponent(workspaceSlug)}`,
      input,
    );
    return workspaceSchema.parse(data);
  },

  async reorder(projectSlug: string, input: ReorderWorkspacesInput): Promise<void> {
    await http.put(
      `/projects/${encodeURIComponent(projectSlug)}/workspaces/order`,
      input,
    );
  },

  async createRoom(
    projectSlug: string,
    workspaceSlug: string,
    input: CreateWorkspaceRoomInput,
  ): Promise<WorkspaceRoom> {
    const { data } = await http.post<unknown>(
      `/projects/${encodeURIComponent(projectSlug)}/workspaces/${encodeURIComponent(workspaceSlug)}/rooms`,
      input,
    );
    return workspaceRoomSchema.parse(data);
  },

  async updateRoom(
    projectSlug: string,
    workspaceSlug: string,
    roomSlug: string,
    input: UpdateWorkspaceRoomInput,
  ): Promise<WorkspaceRoom> {
    const { data } = await http.patch<unknown>(
      `/projects/${encodeURIComponent(projectSlug)}/workspaces/${encodeURIComponent(workspaceSlug)}/rooms/${encodeURIComponent(roomSlug)}`,
      input,
    );
    return workspaceRoomSchema.parse(data);
  },

  async reorderRooms(
    projectSlug: string,
    workspaceSlug: string,
    input: ReorderWorkspaceRoomsInput,
  ): Promise<void> {
    await http.put(
      `/projects/${encodeURIComponent(projectSlug)}/workspaces/${encodeURIComponent(workspaceSlug)}/rooms/order`,
      input,
    );
  },

  async archiveRoom(
    projectSlug: string,
    workspaceSlug: string,
    roomSlug: string,
  ): Promise<WorkspaceRoom> {
    const { data } = await http.post<unknown>(
      `/projects/${encodeURIComponent(projectSlug)}/workspaces/${encodeURIComponent(workspaceSlug)}/rooms/${encodeURIComponent(roomSlug)}/archive`,
    );
    return workspaceRoomSchema.parse(data);
  },

  async restoreRoom(
    projectSlug: string,
    workspaceSlug: string,
    roomSlug: string,
  ): Promise<WorkspaceRoom> {
    const { data } = await http.post<unknown>(
      `/projects/${encodeURIComponent(projectSlug)}/workspaces/${encodeURIComponent(workspaceSlug)}/rooms/${encodeURIComponent(roomSlug)}/restore`,
    );
    return workspaceRoomSchema.parse(data);
  },
};
