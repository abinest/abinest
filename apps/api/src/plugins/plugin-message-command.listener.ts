import { Injectable, Logger } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";

import { PrismaService } from "../prisma/prisma.service";

import { PluginCommandRegistry } from "./plugin-command-registry";
import { MESSAGE_COMMAND_EVENT, type MessageCommandEvent } from "./plugin-events";
import { parseSlashCommand } from "./plugin-slash-command";

@Injectable()
export class PluginMessageCommandListener {
  private readonly logger = new Logger(PluginMessageCommandListener.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly commands: PluginCommandRegistry,
  ) {}

  @OnEvent(MESSAGE_COMMAND_EVENT, { async: true })
  async handle(payload: MessageCommandEvent): Promise<void> {
    const { room, message } = payload;
    if (room.kind !== "CHAT" && room.kind !== "GROUP") {
      return;
    }
    const author = await this.prisma.user.findUnique({
      where: { id: message.author.id },
      select: { role: true },
    });
    if (!author || author.role === "BOT") {
      return;
    }
    const parsed = parseSlashCommand(message.body);
    if (!parsed) {
      return;
    }
    const command = this.commands.lookup(parsed.name);
    if (!command) {
      return;
    }
    try {
      await command.handle({
        name: parsed.name,
        args: parsed.args,
        roomId: room.id,
        messageId: message.id,
        userId: message.author.id,
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(`plugin ${command.pluginId} command ${parsed.name} failed: ${reason}`);
    }
  }
}
