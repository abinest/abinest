import { type INestApplication, VersioningType } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { ZodValidationPipe } from "nestjs-zod";
import request from "supertest";

import { createCsrfToken } from "../../src/auth/csrf";
import { CsrfGuard } from "../../src/auth/guards/csrf.guard";
import { RolesGuard } from "../../src/auth/guards/roles.guard";
import { SessionGuard } from "../../src/auth/guards/session.guard";
import { SessionService } from "../../src/auth/session.service";
import { AllExceptionsFilter } from "../../src/common/filters/all-exceptions.filter";
import { AppConfigService } from "../../src/config/app-config.service";
import { deriveSecretKey } from "../../src/config/derive-key";
import { MailService } from "../../src/mail/mail.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { ProjectNotifier } from "../../src/projects/project-notifier";
import { ProjectsController } from "../../src/projects/projects.controller";
import { ProjectsService } from "../../src/projects/projects.service";
import { SystemSettingsController } from "../../src/system/system-settings.controller";
import { SYSTEM_CORE_VERSION } from "../../src/system/update-check.service";
import { SettingsCipher } from "../../src/system-settings/settings-cipher";
import { SystemSettingsService } from "../../src/system-settings/system-settings.service";
import { mockDeriveKey } from "../config/mock-derive-key";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

jest.mock("../../src/projects/project-notifier", () => ({
  ProjectNotifier: class ProjectNotifier {},
}));

const SECRET = "x".repeat(32);
const ADMIN = { userId: "admin", email: "admin@example.com", role: "ADMIN", sessionId: "s1" };
const USER = { userId: "user", email: "user@example.com", role: "USER", sessionId: "s2" };

const existing = {
  id: "project-1",
  name: "Acme",
  slug: "acme",
  description: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  memberships: [{ role: "ADMIN" }],
};

describe("project creation setting HTTP", () => {
  let app: INestApplication;

  const sessions = { authenticate: jest.fn() };
  const project = {
    findMany: jest.fn(async () => []),
    findUnique: jest.fn(async () => existing),
    create: jest.fn(async ({ data }: { data: { name: string; slug: string } }) => ({
      ...existing,
      name: data.name,
      slug: data.slug,
    })),
    update: jest.fn(async () => ({ ...existing, description: "Edited" })),
  };
  const joinToken = {
    create: jest.fn(async ({ data }: { data: object }) => ({
      id: "token-1",
      revokedAt: null,
      ...data,
    })),
  };
  const prisma = {
    systemSetting: { findMany: async () => [], upsert: async () => ({}) },
    project,
    joinToken,
    $transaction: async (run: (tx: unknown) => Promise<unknown>) => run(prisma),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ProjectsController, SystemSettingsController],
      providers: [
        { provide: APP_GUARD, useClass: CsrfGuard },
        { provide: APP_GUARD, useClass: SessionGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
        {
          provide: AppConfigService,
          useValue: {
            isProduction: false,
            deriveKey: mockDeriveKey(SECRET),
            corsOrigins: [],
          },
        },
        { provide: SessionService, useValue: sessions },
        { provide: PrismaService, useValue: prisma },
        { provide: ProjectNotifier, useValue: {} },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
        { provide: MailService, useValue: {} },
        { provide: SYSTEM_CORE_VERSION, useValue: "1.2.3" },
        SettingsCipher,
        SystemSettingsService,
        ProjectsService,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix("api");
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });
    app.useGlobalPipes(new ZodValidationPipe());
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await projectCreation("everyone");
    jest.clearAllMocks();
  });

  function send(caller: typeof USER, method: "post" | "patch", path: string, body: object) {
    sessions.authenticate.mockResolvedValue(caller);
    const csrf = createCsrfToken(deriveSecretKey(SECRET, "csrf"));
    return request(app.getHttpServer() as never)
      [method](`/api/v1${path}`)
      .set("Cookie", `sid=raw; csrf=${csrf}`)
      .set("X-CSRF-Token", csrf)
      .send(body);
  }

  async function projectCreation(mode: string): Promise<void> {
    await send(ADMIN, "patch", "/system/settings/access", { projectCreation: mode }).expect(200);
  }

  const create = (caller: typeof USER) => send(caller, "post", "/projects", { name: "New" });

  it.each([
    ["USER", USER],
    ["ADMIN", ADMIN],
  ])("lets a %s create by default", async (_role, caller) => {
    await create(caller).expect(201);

    expect(project.create).toHaveBeenCalledTimes(1);
  });

  it("rejects a USER when only admins can create", async () => {
    await projectCreation("admins");

    const res = await create(USER).expect(403);

    expect(res.body).toMatchObject({ code: "PROJECT_CREATION_RESTRICTED" });
    expect(project.create).not.toHaveBeenCalled();
  });

  it("lets a platform admin create when only admins can create", async () => {
    await projectCreation("admins");

    await create(ADMIN).expect(201);

    expect(project.create).toHaveBeenCalledTimes(1);
  });

  it("leaves existing project admins their edit and invite rights", async () => {
    await projectCreation("admins");

    await send(USER, "patch", "/projects/acme", { description: "Edited" }).expect(200);
    await send(USER, "post", "/projects/acme/join-tokens", { duration: "1d" }).expect(201);

    expect(project.update).toHaveBeenCalledTimes(1);
    expect(joinToken.create).toHaveBeenCalledTimes(1);
  });
});
