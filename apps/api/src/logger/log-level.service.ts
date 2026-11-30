import { Inject, Injectable, type OnApplicationBootstrap } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { type Logger } from "pino";

import { AppConfigService } from "../config/app-config.service";
import { SystemSettingsService } from "../system-settings/system-settings.service";
import {
  SYSTEM_SETTINGS_CHANGED_EVENT,
  type SystemSettingsChangedEvent,
} from "../system-settings/system-settings.types";

import { ROOT_LOGGER } from "./root-logger.module";

@Injectable()
export class LogLevelService implements OnApplicationBootstrap {
  constructor(
    @Inject(ROOT_LOGGER) private readonly logger: Logger,
    private readonly config: AppConfigService,
    private readonly settings: SystemSettingsService,
  ) {}

  // Not `onModuleInit`: the settings snapshot is only guaranteed to be loaded after all of those.
  onApplicationBootstrap(): void {
    this.apply();
  }

  @OnEvent(SYSTEM_SETTINGS_CHANGED_EVENT)
  onSettingsChanged({ group }: SystemSettingsChangedEvent): void {
    if (group === "diagnostics") {
      this.apply();
    }
  }

  private apply(): void {
    this.logger.level = this.settings.get("diagnostics").logLevel ?? this.config.logLevel;
  }
}
