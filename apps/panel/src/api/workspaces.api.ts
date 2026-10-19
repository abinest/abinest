import {
  type CreateWorkspaceInput,
  type CreateWorkspaceRoomInput,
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
};
