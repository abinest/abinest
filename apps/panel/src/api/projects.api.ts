import {
  type CreateProjectInput,
  type Project,
  type ProjectListPage,
  type UpdateProjectInput,
  projectListPageSchema,
  projectSchema,
} from "@app/contracts";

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
};
