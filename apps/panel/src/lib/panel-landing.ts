import { type Directory, type DirectoryWorkspace } from "@abinest/contracts";

export type SetupStep =
  | { kind: "project" }
  | { kind: "member" }
  | { kind: "workspace"; projectSlug: string }
  | { kind: "room"; projectSlug: string; workspaceSlug: string };

function byPosition(left: { position: number }, right: { position: number }): number {
  return left.position - right.position;
}

function firstActiveRoomId(workspace: DirectoryWorkspace): string | null {
  const active = workspace.rooms
    .filter((room) => room.archivedAt === null)
    .sort((left, right) => (left.position ?? 0) - (right.position ?? 0));
  return active[0]?.id ?? null;
}

/** First non-archived workspace room in directory order. Skips private and group rooms. */
export function firstActiveRoom(directory: Directory): string | null {
  for (const project of directory.projects) {
    const workspaces = [...project.workspaces].sort(byPosition);
    for (const workspace of workspaces) {
      const roomId = firstActiveRoomId(workspace);
      if (roomId) {
        return roomId;
      }
    }
  }
  return null;
}

/** Next setup step when the directory has no active workspace room. */
export function setupStep(directory: Directory): SetupStep {
  if (directory.projects.length === 0) {
    return { kind: "project" };
  }

  const project = directory.projects.find((row) => row.membershipRole === "ADMIN");
  if (!project) {
    return { kind: "member" };
  }

  const workspace = [...project.workspaces].sort(byPosition)[0];
  if (!workspace) {
    return { kind: "workspace", projectSlug: project.slug };
  }

  return {
    kind: "room",
    projectSlug: project.slug,
    workspaceSlug: workspace.slug,
  };
}
