import { type INestApplication, VersioningType } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { type NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import { ZodValidationPipe } from "nestjs-zod";

import { CsrfGuard } from "../../src/auth/guards/csrf.guard";
import { SessionGuard } from "../../src/auth/guards/session.guard";
import { SessionService } from "../../src/auth/session.service";
import { CallsWebhookController } from "../../src/calls/calls-webhook.controller";
import { CallsService } from "../../src/calls/calls.service";
import { LIVEKIT_CLIENT, LiveKitServerClient } from "../../src/calls/livekit.client";
import { AllExceptionsFilter } from "../../src/common/filters/all-exceptions.filter";
import { registerWebhookBodyParser } from "../../src/common/webhook-body-parser";
import { AppConfigService } from "../../src/config/app-config.service";

export async function createWebhookApp(
  calls: unknown,
  config: object,
  beforeParsers?: (app: NestExpressApplication) => void,
): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    controllers: [CallsWebhookController],
    providers: [
      { provide: APP_GUARD, useClass: CsrfGuard },
      { provide: APP_GUARD, useClass: SessionGuard },
      { provide: CallsService, useValue: calls },
      { provide: AppConfigService, useValue: config },
      { provide: SessionService, useValue: {} },
      { provide: LIVEKIT_CLIENT, useValue: new LiveKitServerClient(config as AppConfigService) },
    ],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  beforeParsers?.(app);
  registerWebhookBodyParser(app);
  app.setGlobalPrefix("api");
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });
  app.useGlobalPipes(new ZodValidationPipe());
  app.useGlobalFilters(new AllExceptionsFilter());
  await app.init();
  return app;
}
