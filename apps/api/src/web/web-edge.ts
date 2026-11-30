import { Logger } from "@nestjs/common";
import { type NestExpressApplication } from "@nestjs/platform-express";

import { type AppConfigService } from "../config/app-config.service";

import { createPanelMiddleware } from "./panel-static";

/** Call before any body parser and before init(), so that Nest middleware never sees these requests. */
export function registerWebEdge(
  app: NestExpressApplication,
  config: Pick<AppConfigService, "panelDir">,
): void {
  const logger = new Logger("WebEdge");
  const panel = createPanelMiddleware(config.panelDir);
  if (!panel) {
    logger.log(`No panel build in ${config.panelDir}; the panel is not served`);
    return;
  }
  app.use(panel);
  logger.log(`Serving the panel from ${config.panelDir}`);
}
