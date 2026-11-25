import { parseLeadingCommand } from "@abinest/contracts";
import { Injectable, Logger } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";

import { MESSAGE_CREATED_EVENT } from "../messages/message-events";
import { type MessageCreatedEvent } from "../messages/messages.types";

import { PluginCommandRegistry } from "./plugin-command-registry";
import { readPluginHttpError } from "./worker/plugin-worker.protocol";

@Injectable()
export class PluginMessageCommandListener {
  private readonly logger = new Logger(PluginMessageCommandListener.name);

  constructor(private readonly commands: PluginCommandRegistry) {}

  @OnEvent(MESSAGE_CREATED_EVENT, { async: true })
  async handle(payload: MessageCreatedEvent): Promise<void> {
    const { room, message, author } = payload;
    const parsed = parseLeadingCommand(message.body);
    if (!parsed) {
      return;
    }
    if (room.kind !== "CHAT" && room.kind !== "GROUP") {
      return;
    }
    if (author.role === "BOT") {
      return;
    }
    const command = this.commands.lookup(parsed.name);
    if (!command) {
      return;
    }
    try {
      const result = await command.handle({
        name: parsed.name,
        args: parsed.args,
        roomId: room.id,
        messageId: message.id,
        userId: author.userId,
      });
      const rejection = readPluginHttpError(result);
      if (rejection) {
        this.logger.error(
          `plugin ${command.pluginId} command ${parsed.name} failed: ${rejection.code} ${rejection.message}`,
        );
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(`plugin ${command.pluginId} command ${parsed.name} failed: ${reason}`);
    }
  }
}
