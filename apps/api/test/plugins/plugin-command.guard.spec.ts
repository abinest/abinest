import { ErrorCode } from "@abinest/contracts";

import { MessageCreateGuards } from "../../src/messages/message-create-guards";
import { PluginCommandRegistry } from "../../src/plugins/plugin-command-registry";
import { PluginCommandGuard } from "../../src/plugins/plugin-command.guard";

describe("PluginCommandGuard", () => {
  const commands = new PluginCommandRegistry();
  commands.register("hello", { name: "hello", handle: () => undefined });
  const guards = new MessageCreateGuards();
  new PluginCommandGuard(commands, guards);

  const check = (kind: string, body: string, role: "USER" | "ADMIN" | "BOT" = "USER") =>
    guards.assertCanCreate({
      author: { userId: "user-a", role },
      room: { id: "r1", kind } as never,
      body,
    });

  it("accepts a registered leading command in chat and group", async () => {
    await expect(check("CHAT", "<command:hello> x")).resolves.toBeUndefined();
    await expect(check("GROUP", "<command:hello>")).resolves.toBeUndefined();
  });

  it("rejects an unregistered leading command", async () => {
    await expect(check("CHAT", "<command:gone> x")).rejects.toMatchObject({
      code: ErrorCode.COMMAND_INVALID,
    });
  });

  it("rejects a leading command in private and announcement rooms", async () => {
    await expect(check("PRIVATE", "<command:hello>")).rejects.toMatchObject({
      code: ErrorCode.COMMAND_INVALID,
    });
    await expect(check("ANNOUNCEMENT", "<command:hello>")).rejects.toMatchObject({
      code: ErrorCode.COMMAND_INVALID,
    });
  });

  it("ignores plain bodies, mid-body tokens and typed slash text", async () => {
    for (const body of ["merhaba", "try <command:gone>", "/gone", ""]) {
      await expect(check("PRIVATE", body)).resolves.toBeUndefined();
    }
  });

  it("does not reject a BOT author", async () => {
    await expect(check("CHAT", "<command:gone>", "BOT")).resolves.toBeUndefined();
  });
});
