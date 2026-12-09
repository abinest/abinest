import { access, readFile } from "node:fs/promises";
import { join } from "node:path";

import {
  ErrorCode,
  PLUGIN_UI_ENTRY,
  PLUGIN_UI_STYLE,
  type PluginRoomTypeList,
  type PluginUiEntry,
  type PluginUiList,
} from "@abinest/contracts";
import { Controller, Get, Param, Res, StreamableFile } from "@nestjs/common";
import { type Response } from "express";

import { AppException } from "../common/errors/app.exception";

import { PluginHost } from "./plugin-host";
import { PluginRoomTypeRegistry } from "./plugin-room-type-registry";
import { type DiscoveredPlugin } from "./plugins.types";

/**
 * Panel entries and room types for any signed-in user. There is no class-level role:
 * `PluginsController` is admin-only. Asset routes read two fixed files, so no path parameter can
 * reach anything else.
 */
@Controller("plugins")
export class PluginUiController {
  constructor(
    private readonly host: PluginHost,
    private readonly roomTypes: PluginRoomTypeRegistry,
  ) {}

  @Get("room-types")
  listRoomTypes(): PluginRoomTypeList {
    return { data: this.roomTypes.list() };
  }

  @Get("ui")
  async list(): Promise<PluginUiList> {
    const data: PluginUiEntry[] = [];
    for (const plugin of await this.host.discover()) {
      if (!this.host.isRunning(plugin.pluginId) || plugin.manifest.ui !== true) {
        continue;
      }
      if (!(await exists(join(plugin.root, PLUGIN_UI_ENTRY)))) {
        continue;
      }
      const base = `/api/v1/plugins/${plugin.pluginId}`;
      const version = encodeURIComponent(plugin.manifest.version);
      data.push({
        pluginId: plugin.pluginId,
        version: plugin.manifest.version,
        script: `${base}/ui.js?v=${version}`,
        style: (await exists(join(plugin.root, PLUGIN_UI_STYLE)))
          ? `${base}/ui.css?v=${version}`
          : null,
      });
    }
    data.sort((a, b) => (a.pluginId < b.pluginId ? -1 : a.pluginId > b.pluginId ? 1 : 0));
    return { data };
  }

  @Get(":pluginId/ui.js")
  script(
    @Param("pluginId") pluginId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    return this.serve(pluginId, PLUGIN_UI_ENTRY, "text/javascript; charset=utf-8", res);
  }

  @Get(":pluginId/ui.css")
  style(
    @Param("pluginId") pluginId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    return this.serve(pluginId, PLUGIN_UI_STYLE, "text/css; charset=utf-8", res);
  }

  private async serve(
    pluginId: string,
    file: string,
    type: string,
    res: Response,
  ): Promise<StreamableFile> {
    const plugin = await this.runningUiPlugin(pluginId);
    let bytes: Buffer;
    try {
      bytes = await readFile(join(plugin.root, file));
    } catch {
      throw new AppException(ErrorCode.PLUGIN_NOT_FOUND);
    }
    res.set("Cache-Control", "no-cache");
    return new StreamableFile(bytes, { type });
  }

  private async runningUiPlugin(pluginId: string): Promise<DiscoveredPlugin> {
    const plugin = this.host.isRunning(pluginId) ? await this.host.find(pluginId) : null;
    if (plugin?.manifest.ui === true) {
      return plugin;
    }
    throw new AppException(ErrorCode.PLUGIN_NOT_FOUND);
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}
