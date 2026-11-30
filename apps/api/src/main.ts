import { VersioningType } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { type NestExpressApplication } from "@nestjs/platform-express";
import cookieParser from "cookie-parser";
import { Logger } from "nestjs-pino";
import { ZodValidationPipe } from "nestjs-zod";

import { AppModule } from "./app.module";
import { AllExceptionsFilter } from "./common/filters/all-exceptions.filter";
import { registerWebhookBodyParser } from "./common/webhook-body-parser";
import { AppConfigService } from "./config/app-config.service";
import { registerWebEdge } from "./web/web-edge";

async function bootstrap() {
  // Buffer early logs until the Pino logger is resolved so nothing is lost.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  const logger = app.get(Logger);
  app.useLogger(logger);

  // Express 5's default "simple" parser keeps `filter[role]` as a flat key, and
  // the Zod query DTO then strips it. List contracts expect `?filter[field]=value`
  // as a nested object.
  app.set("query parser", "extended");
  // Honor X-Forwarded-Proto so Secure cookies work behind a TLS-terminating reverse proxy.
  app.set("trust proxy", 1);

  const config = app.get(AppConfigService);

  registerWebEdge(app, config);
  app.use(cookieParser());
  registerWebhookBodyParser(app);

  app.setGlobalPrefix("api");
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });

  app.useGlobalPipes(new ZodValidationPipe());
  app.useGlobalFilters(new AllExceptionsFilter());

  app.enableCors({
    origin: config.corsOrigins.length > 0 ? config.corsOrigins : true,
    credentials: true,
  });

  await app.listen(config.port);
  logger.log(`API listening on http://localhost:${config.port}/api`, "Bootstrap");
}

void bootstrap();
