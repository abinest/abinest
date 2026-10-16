import { type Workspace, type WorkspaceRoom } from "@app/contracts";

export function toWorkspace(row: {
  id: string;
  name: string;
  slug: string;
  createdAt: Date;
  updatedAt: Date;
  project: { slug: string };
}): Workspace {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    projectSlug: row.project.slug,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toWorkspaceRoom(row: {
  id: string;
  name: string;
  slug: string;
  kind: "ANNOUNCEMENT" | "CHAT";
  createdAt: Date;
  updatedAt: Date;
}): WorkspaceRoom {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    kind: row.kind,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
