import { ErrorCode } from "@abinest/contracts";
import { type PluginChannelDefinition } from "@abinest/plugin-sdk-server";
import { Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";

// Name, scope and room kind values are validated by the worker boundary schema.
@Injectable()
export class PluginChannelRegistry {
  private readonly channels = new Map<string, Map<string, PluginChannelDefinition>>();

  register(pluginId: string, channel: PluginChannelDefinition): void {
    const { name, scope, roomKinds, authorize } = channel;

    if (roomKinds !== undefined) {
      if (scope === undefined) {
        throw new AppException(ErrorCode.VALIDATION_FAILED, {
          detail: "roomKinds requires a scope",
        });
      }
      if (roomKinds.length === 0 || new Set(roomKinds).size !== roomKinds.length) {
        throw new AppException(ErrorCode.VALIDATION_FAILED, {
          detail: "roomKinds must be a non-empty list of distinct room kinds",
        });
      }
    }
    if (scope === undefined && authorize === undefined) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: `channel "${name}" without a scope requires authorize`,
      });
    }

    const channels = this.channels.get(pluginId) ?? new Map<string, PluginChannelDefinition>();
    if (channels.has(name)) {
      throw new AppException(ErrorCode.CONFLICT, { detail: `Duplicate plugin channel ${name}` });
    }
    channels.set(name, channel);
    this.channels.set(pluginId, channels);
  }

  get(pluginId: string, name: string): PluginChannelDefinition | undefined {
    return this.channels.get(pluginId)?.get(name);
  }

  clear(pluginId: string): void {
    this.channels.delete(pluginId);
  }
}
