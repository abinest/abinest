import {
  type CreateJoinTokenInput,
  type CreateProjectInput,
  type JoinToken,
  type JoinTokenList,
  type JoinTokenPreview,
  type Project,
  type ProjectListPage,
  type ProjectMember,
  type ProjectMemberList,
  type UpdateMembershipRoleInput,
  type UpdateProjectInput,
  joinTokenListSchema,
  joinTokenPreviewSchema,
  joinTokenSchema,
  projectListPageSchema,
  projectMemberListSchema,
  projectMemberSchema,
  projectSchema,
} from "@abinest/contracts";

import { http } from "./http";

export interface ListProjectsParams {
  limit?: number;
  cursor?: string;
  sort?: string;
}

/** Project endpoints. Responses are checked against the shared contracts. */
export const projectsApi = {
  async list(params: ListProjectsParams = {}): Promise<ProjectListPage> {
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

    const { data } = await http.get<unknown>("/projects", { params: query });
    return projectListPageSchema.parse(data);
  },

  async create(input: CreateProjectInput): Promise<Project> {
    const { data } = await http.post<unknown>("/projects", input);
    return projectSchema.parse(data);
  },

  async get(slug: string): Promise<Project> {
    const { data } = await http.get<unknown>(`/projects/${encodeURIComponent(slug)}`);
    return projectSchema.parse(data);
  },

  async update(slug: string, input: UpdateProjectInput): Promise<Project> {
    const { data } = await http.patch<unknown>(`/projects/${encodeURIComponent(slug)}`, input);
    return projectSchema.parse(data);
  },

  async remove(slug: string): Promise<void> {
    await http.delete(`/projects/${encodeURIComponent(slug)}`);
  },

  async listMembers(slug: string): Promise<ProjectMemberList> {
    const { data } = await http.get<unknown>(`/projects/${encodeURIComponent(slug)}/members`);
    return projectMemberListSchema.parse(data);
  },

  async removeMember(slug: string, userId: string): Promise<void> {
    await http.delete(
      `/projects/${encodeURIComponent(slug)}/members/${encodeURIComponent(userId)}`,
    );
  },

  async updateMemberRole(
    slug: string,
    userId: string,
    input: UpdateMembershipRoleInput,
  ): Promise<ProjectMember> {
    const { data } = await http.patch<unknown>(
      `/projects/${encodeURIComponent(slug)}/members/${encodeURIComponent(userId)}`,
      input,
    );
    return projectMemberSchema.parse(data);
  },

  async listJoinTokens(slug: string): Promise<JoinTokenList> {
    const { data } = await http.get<unknown>(`/projects/${encodeURIComponent(slug)}/join-tokens`);
    return joinTokenListSchema.parse(data);
  },

  async createJoinToken(slug: string, input: CreateJoinTokenInput): Promise<JoinToken> {
    const { data } = await http.post<unknown>(
      `/projects/${encodeURIComponent(slug)}/join-tokens`,
      input,
    );
    return joinTokenSchema.parse(data);
  },

  async revokeJoinToken(slug: string, tokenId: string): Promise<JoinToken> {
    const { data } = await http.post<unknown>(
      `/projects/${encodeURIComponent(slug)}/join-tokens/${encodeURIComponent(tokenId)}/revoke`,
    );
    return joinTokenSchema.parse(data);
  },

  async previewJoinToken(token: string): Promise<JoinTokenPreview> {
    const { data } = await http.get<unknown>(`/join-tokens/${encodeURIComponent(token)}`);
    return joinTokenPreviewSchema.parse(data);
  },

  async acceptJoinToken(token: string): Promise<Project> {
    const { data } = await http.post<unknown>(`/join-tokens/${encodeURIComponent(token)}/accept`);
    return projectSchema.parse(data);
  },
};
