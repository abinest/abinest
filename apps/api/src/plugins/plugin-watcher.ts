import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from "@nestjs/common";

import { AppConfigService } from "../config/app-config.service";

import { PluginFileWatcher, type WatchFn } from "./plugin-file-watcher";
import { PluginHost } from "./plugin-host";
import { PluginsService } from "./plugins.service";

/** Dev hot reload: owns the chokidar watcher when `PLUGINS_WATCH` resolves to true. */
@Injectable()
export class PluginWatcher implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(PluginWatcher.name);
  private watcher?: PluginFileWatcher;

  constructor(
    private readonly config: AppConfigService,
    private readonly host: PluginHost,
    private readonly plugins: PluginsService,
  ) {}

  // Bootstrap runs after every module's onModuleInit, so plugins are already launched.
  async onApplicationBootstrap(): Promise<void> {
    if (!this.config.pluginsWatch) {
      return;
    }

    const watch = await this.loadWatch();
    this.watcher = new PluginFileWatcher((id) => this.plugins.reload(id), watch);
    this.watcher.start(await this.host.discover());
    this.logger.log("Watching plugin files for hot reload.");
  }

  async onModuleDestroy(): Promise<void> {
    await this.watcher?.close();
  }

  /** chokidar is ESM-only and dev-only, so it is imported lazily and never when watching is off. */
  protected async loadWatch(): Promise<WatchFn> {
    const { watch } = await import("chokidar");
    return (paths) => watch(paths, { ignoreInitial: true });
  }
}
