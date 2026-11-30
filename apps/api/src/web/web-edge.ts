import { type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { type Duplex } from "node:stream";

import { Logger } from "@nestjs/common";
import { type NestExpressApplication } from "@nestjs/platform-express";

import { type AppConfigService } from "../config/app-config.service";

import {
  type LiveKitProxyConfig,
  LiveKitSignalingProxy,
  refuseUpgrade,
  SIGNALING_PREFIX,
} from "./livekit-proxy";
import { createPanelMiddleware } from "./panel-static";

const REALTIME_UPGRADE_PREFIX = "/socket.io/";

export type WebEdgeConfig = Pick<AppConfigService, "panelDir"> & LiveKitProxyConfig;

/** Call before any body parser and before init(), so that Nest middleware never sees these requests. */
export function registerWebEdge(app: NestExpressApplication, config: WebEdgeConfig): void {
  const signaling = new LiveKitSignalingProxy(config);
  app.use(SIGNALING_PREFIX, (req: IncomingMessage, res: ServerResponse) => {
    signaling.handleRequest(req, res);
  });
  routeUpgrades(app.getHttpServer() as Server, signaling);
  registerPanel(app, config.panelDir);
}

// The realtime gateway sets `destroyUpgrade: false`, so every other upgrade must be ended here.
function routeUpgrades(server: Server, signaling: LiveKitSignalingProxy): void {
  server.on("upgrade", (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const url = req.url ?? "";
    // The same test Socket.IO's engine applies before it takes an upgrade on its own listener.
    if (url.startsWith(REALTIME_UPGRADE_PREFIX)) {
      return;
    }
    if (url.toLowerCase().startsWith(`${SIGNALING_PREFIX}/`)) {
      signaling.handleUpgrade(req, socket, head);
      return;
    }
    refuseUpgrade(socket, 404);
  });
}

function registerPanel(app: NestExpressApplication, panelDir: string): void {
  const logger = new Logger("WebEdge");
  const panel = createPanelMiddleware(panelDir);
  if (!panel) {
    logger.log(`No panel build in ${panelDir}; the panel is not served`);
    return;
  }
  app.use(panel);
  logger.log(`Serving the panel from ${panelDir}`);
}
