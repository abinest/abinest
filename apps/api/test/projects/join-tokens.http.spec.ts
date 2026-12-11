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
import { JoinTokensController } from "../../src/projects/join-tokens.controller";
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
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

interface TokenRow {
  id: string;
  projectId: string;
  token: string;
  expiresAt: Date | null;
  revokedAt: Date | null;
  createdById: string;
  createdAt: Date;
}

const project = {
  id: "project-1",
  name: "Acme",
  slug: "acme",
  description: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  memberships: [{ role: "ADMIN" }],
};

describe("join link limit HTTP", () => {
  let app: INestApplication;
  let rows: TokenRow[] = [];

  const withProject = (row: TokenRow | undefined) => (row ? { ...row, project } : null);
  const joinToken = {
    create: jest.fn(async ({ data }: { data: Omit<TokenRow, "id" | "revokedAt"> }) => {
      const row = { id: `token-${rows.length + 1}`, revokedAt: null, ...data };
      rows.push(row);
      return row;
    }),
    findMany: jest.fn(async () => rows.filter((row) => !row.revokedAt)),
    findFirst: jest.fn(async ({ where }: { where: { id: string } }) =>
      rows.find((row) => row.id === where.id),
    ),
    findUnique: jest.fn(async ({ where }: { where: { token: string } }) =>
      withProject(rows.find((row) => row.token === where.token)),
    ),
    update: jest.fn(),
  };
  const membership = {
    findUnique: jest.fn(async () => ({ role: "ADMIN" })),
    create: jest.fn(),
  };
  const prisma = {
    systemSetting: { findMany: async () => [], upsert: async () => ({}) },
    project: { findUnique: async () => project },
    joinToken,
    membership,
    $transaction: async (run: (tx: unknown) => Promise<unknown>) => run(prisma),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ProjectsController, JoinTokensController, SystemSettingsController],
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
        { provide: SessionService, useValue: { authenticate: async () => ADMIN } },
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
    rows = [];
    jest.clearAllMocks();
    await limit("unlimited");
  });

  function send(method: "get" | "post" | "patch", path: string, body?: object) {
    const csrf = createCsrfToken(deriveSecretKey(SECRET, "csrf"));
    return request(app.getHttpServer() as never)
      [method](`/api/v1${path}`)
      .set("Cookie", `sid=raw; csrf=${csrf}`)
      .set("X-CSRF-Token", csrf)
      .send(body);
  }

  async function limit(maxJoinLinkDuration: string): Promise<void> {
    await send("patch", "/system/settings/access", { maxJoinLinkDuration }).expect(200);
  }

  function seed(ageMs: number, overrides: Partial<TokenRow> = {}): TokenRow {
    const row: TokenRow = {
      id: `token-${rows.length + 1}`,
      projectId: project.id,
      token: `raw-${rows.length + 1}`,
      expiresAt: null,
      revokedAt: null,
      createdById: ADMIN.userId,
      createdAt: new Date(Date.now() - ageMs),
      ...overrides,
    };
    rows.push(row);
    return row;
  }

  const expiry = (row: TokenRow, ms: number) =>
    new Date(row.createdAt.getTime() + ms).toISOString();

  async function listed(): Promise<{ status: string; expiresAt: string | null }[]> {
    const res = await send("get", "/projects/acme/join-tokens").expect(200);
    return (res.body as { data: { status: string; expiresAt: string | null }[] }).data;
  }

  async function expectInactive(method: "get" | "post", path: string): Promise<void> {
    const res = await send(method, path).expect(409);
    expect(res.body).toMatchObject({ code: "JOIN_TOKEN_INACTIVE" });
  }

  it("expires an old unlimited token under 7d everywhere", async () => {
    const row = seed(10 * DAY_MS);
    await limit("7d");

    expect(await listed()).toMatchObject([
      { status: "expired", expiresAt: expiry(row, 7 * DAY_MS) },
    ]);
    await expectInactive("get", `/join-tokens/${row.token}`);
    await expectInactive("post", `/join-tokens/${row.token}/accept`);
    await expectInactive("post", `/projects/acme/join-tokens/${row.id}/revoke`);
    expect(membership.create).not.toHaveBeenCalled();
  });

  it("keeps a recent token active and reports the capped expiry", async () => {
    const row = seed(2 * DAY_MS);
    await limit("7d");

    expect(await listed()).toMatchObject([
      { status: "active", expiresAt: expiry(row, 7 * DAY_MS) },
    ]);
    await send("get", `/join-tokens/${row.token}`).expect(200);
    await send("post", `/join-tokens/${row.token}/accept`).expect(201);
  });

  it("keeps a shorter stored expiry", async () => {
    const row = seed(HOUR_MS / 2);
    row.expiresAt = new Date(row.createdAt.getTime() + HOUR_MS);
    await limit("7d");

    expect(await listed()).toMatchObject([{ status: "active", expiresAt: expiry(row, HOUR_MS) }]);
  });

  it("restores only what the limit expired once it is relaxed", async () => {
    const capped = seed(10 * DAY_MS);
    const past = seed(10 * DAY_MS, { expiresAt: new Date(Date.now() - DAY_MS) });
    const revoked = seed(10 * DAY_MS, { revokedAt: new Date() });
    await limit("7d");
    await expectInactive("get", `/join-tokens/${capped.token}`);

    await limit("unlimited");

    await send("get", `/join-tokens/${capped.token}`).expect(200);
    await expectInactive("get", `/join-tokens/${past.token}`);
    await expectInactive("get", `/join-tokens/${revoked.token}`);
  });

  it("never writes a token row when the limit changes or a token is read", async () => {
    seed(10 * DAY_MS);
    const before = structuredClone(rows);

    await limit("1h");
    await listed();
    await limit("unlimited");

    expect(rows).toStrictEqual(before);
    expect(joinToken.update).not.toHaveBeenCalled();
    expect(joinToken.create).not.toHaveBeenCalled();
  });

  it.each(["unlimited", "30d"])("rejects a %s link under 7d", async (duration) => {
    await limit("7d");

    const res = await send("post", "/projects/acme/join-tokens", { duration }).expect(422);

    expect(res.body).toMatchObject({ code: "JOIN_LINK_DURATION_NOT_ALLOWED" });
    expect(joinToken.create).not.toHaveBeenCalled();
  });

  it("accepts a link at the limit", async () => {
    await limit("7d");

    const res = await send("post", "/projects/acme/join-tokens", { duration: "7d" }).expect(201);

    const [row] = rows;
    expect(res.body).toMatchObject({ status: "active", expiresAt: expiry(row!, 7 * DAY_MS) });
  });

  it("accepts an unlimited link by default", async () => {
    const res = await send("post", "/projects/acme/join-tokens", {
      duration: "unlimited",
    }).expect(201);

    expect(res.body).toMatchObject({ status: "active", expiresAt: null });
  });
});
