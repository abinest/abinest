import { Global, Module, type ModuleMetadata, type Type } from "@nestjs/common";
import { Test } from "@nestjs/testing";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

jest.mock("../../src/generated/prisma/client", () => ({
  NotificationChannel: { IN_APP: "IN_APP", EMAIL: "EMAIL", SMS: "SMS" },
}));

// The real module pulls in auth and its whole dependency graph.
jest.mock("../../src/realtime/realtime.module", () => {
  const { Module } = jest.requireActual<{ Module: (metadata: ModuleMetadata) => ClassDecorator }>(
    "@nestjs/common",
  );
  const { RealtimePublisher } = jest.requireActual<Record<string, Type<unknown>>>(
    "../../src/realtime/realtime.publisher",
  );
  class RealtimeModule {}
  Module({ providers: [RealtimePublisher], exports: [RealtimePublisher] })(RealtimeModule);
  return { RealtimeModule };
});

/** One export of a module loaded inside the isolated registry. */
function load(path: string, name: string): Type<unknown> {
  return jest.requireActual<Record<string, Type<unknown>>>(path)[name];
}

/** The module reads `REDIS_URL` when it is imported, so each case loads a fresh copy. */
describe("NotificationModule without REDIS_URL", () => {
  const original = process.env.REDIS_URL;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.REDIS_URL;
    } else {
      process.env.REDIS_URL = original;
    }
  });

  it.each([undefined, ""])("resolves without a queue or worker when it is %j", async (value) => {
    if (value === undefined) {
      delete process.env.REDIS_URL;
    } else {
      process.env.REDIS_URL = value;
    }

    await jest.isolateModulesAsync(async () => {
      const NotificationModule = load(
        "../../src/notification/notification.module",
        "NotificationModule",
      );
      const NotificationService = load(
        "../../src/notification/notification.service",
        "NotificationService",
      );
      const NotificationProcessor = load(
        "../../src/notification/notification.processor",
        "NotificationProcessor",
      );
      const prismaMock = jest.requireMock<Record<string, Type<unknown>>>(
        "../../src/prisma/prisma.service",
      );
      const tokens: Type<unknown>[] = [
        load("../../src/config/app-config.service", "AppConfigService"),
        prismaMock.PrismaService,
        load("../../src/mail/mail.service", "MailService"),
        load("../../src/system-settings/system-settings.service", "SystemSettingsService"),
      ];

      @Global()
      @Module({
        providers: tokens.map((token) => ({ provide: token, useValue: {} })),
        exports: tokens,
      })
      class HostModule {}

      const app = await Test.createTestingModule({
        imports: [HostModule, NotificationModule],
      }).compile();

      expect(app.get(NotificationService)).toBeInstanceOf(NotificationService);
      expect(() => app.get(NotificationProcessor)).toThrow();
      await app.close();
    });
  });
});
