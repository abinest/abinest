import { type NestExpressApplication } from "@nestjs/platform-express";

/** LiveKit signs a hash of the exact bytes, so its webhooks must reach the handler unparsed. */
export function registerWebhookBodyParser(app: NestExpressApplication): void {
  app.useBodyParser("raw", { type: "application/webhook+json" });
}
