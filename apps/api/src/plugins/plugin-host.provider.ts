import { PluginHost } from "@app/plugin-sdk-server";
import { Logger } from "@nestjs/common";

export function createPluginHost(): PluginHost {
  const logger = new Logger("PluginHost");
  return new PluginHost({
    info: (message) => {
      logger.log(message);
    },
    warn: (message) => {
      logger.warn(message);
    },
    error: (message) => {
      logger.error(message);
    },
  });
}
