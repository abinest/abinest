import { ErrorCode } from "@abinest/contracts";

import { PluginCommandRegistry } from "../../src/plugins/plugin-command-registry";
import { PluginCommandSearchController } from "../../src/plugins/plugin-command-search.controller";
import { type PrismaService } from "../../src/prisma/prisma.service";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

const user = { userId: "user-a" } as never;

function room(kind: string) {
  return {
    id: "r1",
    kind,
    workspaceId: "ws-1",
    workspace: { projectId: "p1", project: { id: "p1", slug: "x" } },
  };
}

describe("PluginCommandSearchController", () => {
  const prisma = {
    room: { findUnique: jest.fn() },
    membership: { findUnique: jest.fn() },
    roomParticipant: { findUnique: jest.fn() },
  };
  const commands = new PluginCommandRegistry();
  commands.register("p", { name: "roll", handle: () => undefined });
  commands.register("p", { name: "hello", description: "Say hello", handle: () => undefined });
  const controller = new PluginCommandSearchController(
    prisma as unknown as PrismaService,
    commands,
  );

  beforeEach(() => {
    prisma.room.findUnique.mockReset();
    prisma.membership.findUnique.mockResolvedValue({ role: "MEMBER", projectId: "p1" });
    prisma.room.findUnique.mockResolvedValue(room("CHAT"));
  });

  it("lists registered commands sorted by name", async () => {
    await expect(controller.search(user, "r1", {})).resolves.toEqual({
      commands: [
        { name: "hello", description: "Say hello" },
        { name: "roll", description: null },
      ],
    });
  });

  it("filters by case-insensitive prefix", async () => {
    await expect(controller.search(user, "r1", { q: "HE" })).resolves.toEqual({
      commands: [{ name: "hello", description: "Say hello" }],
    });
  });

  it("lists nothing for a room that does not dispatch", async () => {
    prisma.room.findUnique.mockResolvedValue(room("ANNOUNCEMENT"));
    await expect(controller.search(user, "r1", {})).resolves.toEqual({ commands: [] });
  });

  it("responds 404 for a room the caller cannot see", async () => {
    prisma.room.findUnique.mockResolvedValue(null);
    await expect(controller.search(user, "r1", {})).rejects.toMatchObject({
      code: ErrorCode.ROOM_NOT_FOUND,
    });
  });
});
