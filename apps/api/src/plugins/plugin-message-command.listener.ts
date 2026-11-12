import { Injectable } from "@nestjs/common";

import { PrismaService } from "../prisma/prisma.service";

import { PluginCommandRegistry } from "./plugin-command-registry";
import { PluginEventDispatcher } from "./plugin-event-dispatcher";
import { MESSAGE_COMMAND_EVENT, type MessageCommandEvent } from "./plugin-events";
import { parseSlashCommand } from "./plugin-slash-command";

@Injectable()
export class PluginMessageCommandListener {
  constructor(
    events: PluginEventDispatcher,
    private readonly prisma: PrismaService,
    private readonly commands: PluginCommandRegistry,
  ) {
    events.on(MESSAGE_COMMAND_EVENT, (payload: MessageCommandEvent) => this.handle(payload));
  }

  private async handle(payload: MessageCommandEvent): Promise<void> {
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
    await command.handle({
      name: parsed.name,
      args: parsed.args,
      roomId: room.id,
      messageId: message.id,
      userId: message.author.id,
    });
  }
}
