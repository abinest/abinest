import { ErrorCode, parseLeadingCommand } from "@abinest/contracts";
import { Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { MessageCreateGuards } from "../messages/message-create-guards";
import { type MessageCreateGuard, type MessageCreateGuardInput } from "../messages/messages.types";

import { PluginCommandRegistry } from "./plugin-command-registry";

/** Rejects a create whose leading command token cannot be dispatched. */
@Injectable()
export class PluginCommandGuard implements MessageCreateGuard {
  constructor(
    private readonly commands: PluginCommandRegistry,
    guards: MessageCreateGuards,
  ) {
    guards.register(this);
  }

  assertCanCreate({ author, room, body }: MessageCreateGuardInput): void {
    const command = parseLeadingCommand(body);
    if (!command || author.role === "BOT") {
      return;
    }
    const dispatching = room.kind === "CHAT" || room.kind === "GROUP";
    if (!dispatching || !this.commands.lookup(command.name)) {
      throw new AppException(ErrorCode.COMMAND_INVALID, {
        detail: "Command is not available in this room.",
      });
    }
  }
}
