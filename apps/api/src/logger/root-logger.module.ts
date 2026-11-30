import { createLogger } from "@abinest/logger";
import { Module } from "@nestjs/common";

import { AppConfigService } from "../config/app-config.service";

export const ROOT_LOGGER = Symbol("ROOT_LOGGER");

/** The one Pino instance behind every API log line, so one `level` write reaches all of them. */
@Module({
  providers: [
    {
      provide: ROOT_LOGGER,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) =>
        createLogger({
          name: "api",
          level: config.logLevel,
          environment: config.nodeEnv,
          pretty: !config.isProduction,
        }),
    },
  ],
  exports: [ROOT_LOGGER],
})
export class RootLoggerModule {}
