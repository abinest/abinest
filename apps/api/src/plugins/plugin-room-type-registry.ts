import { type PluginRoomType } from "@abinest/contracts";
import { Injectable } from "@nestjs/common";

// Does not validate: the worker boundary schema rejects bad and duplicate types.
@Injectable()
export class PluginRoomTypeRegistry {
  private readonly types = new Map<string, Set<string>>();

  register(pluginId: string, type: string): void {
    const types = this.types.get(pluginId) ?? new Set<string>();
    types.add(type);
    this.types.set(pluginId, types);
  }

  has(pluginId: string, type: string): boolean {
    return this.types.get(pluginId)?.has(type) === true;
  }

  list(): PluginRoomType[] {
    return [...this.types]
      .flatMap(([pluginId, types]) => [...types].map((type) => ({ pluginId, type })))
      .sort((a, b) => compare(a.pluginId, b.pluginId) || compare(a.type, b.type));
  }

  clear(pluginId: string): void {
    this.types.delete(pluginId);
  }
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
