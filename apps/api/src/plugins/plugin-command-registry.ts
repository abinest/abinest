import { ErrorCode, PLUGIN_ID_PATTERN } from "@abinest/contracts";
import { type PluginCommand } from "@abinest/plugin-sdk-server";
import { Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";

export interface RegisteredPluginCommand {
  pluginId: string;
  name: string;
  handle: PluginCommand["handle"];
}

@Injectable()
export class PluginCommandRegistry {
  private readonly commands = new Map<string, RegisteredPluginCommand>();

  register(pluginId: string, command: PluginCommand): void {
    if (!pluginId) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "plugin id is required",
      });
    }
    const name = command.name;
    if (!PLUGIN_ID_PATTERN.test(name) || name.length < 1 || name.length > 64) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "command name must match a plugin id",
      });
    }
    if (this.commands.has(name)) {
      throw new AppException(ErrorCode.CONFLICT, {
        detail: `Duplicate plugin command ${name}`,
      });
    }
    this.commands.set(name, {
      pluginId,
      name,
      handle: command.handle,
    });
  }

  lookup(name: string): RegisteredPluginCommand | undefined {
    return this.commands.get(name);
  }

  removeAll(pluginId: string): void {
    for (const [name, command] of this.commands) {
      if (command.pluginId === pluginId) {
        this.commands.delete(name);
      }
    }
  }
}
