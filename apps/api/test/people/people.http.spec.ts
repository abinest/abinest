import { ErrorCode } from "@abinest/contracts";
import { type INestApplication, VersioningType } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { ZodValidationPipe } from "nestjs-zod";
import request from "supertest";

import { CsrfGuard } from "../../src/auth/guards/csrf.guard";
import { RolesGuard } from "../../src/auth/guards/roles.guard";
import { SessionGuard } from "../../src/auth/guards/session.guard";
import { SessionService } from "../../src/auth/session.service";
import { AllExceptionsFilter } from "../../src/common/filters/all-exceptions.filter";
import { AppConfigService } from "../../src/config/app-config.service";
import { PeopleController } from "../../src/people/people.controller";
import { PeopleService } from "../../src/people/people.service";
import { mockDeriveKey } from "../config/mock-derive-key";

describe("people HTTP", () => {
  let app: INestApplication;

  const sessions = { authenticate: jest.fn() };
  const people = { search: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [PeopleController],
      providers: [
        { provide: APP_GUARD, useClass: CsrfGuard },
        { provide: APP_GUARD, useClass: SessionGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
        {
          provide: AppConfigService,
          useValue: {
            isProduction: false,
            deriveKey: mockDeriveKey("x".repeat(32)),
            corsOrigins: [],
          },
        },
        { provide: SessionService, useValue: sessions },
        { provide: PeopleService, useValue: people },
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

  beforeEach(() => {
    jest.clearAllMocks();
    people.search.mockResolvedValue({ data: [] });
  });

  function signInAs(role: "USER" | "ADMIN") {
    sessions.authenticate.mockResolvedValue({
      userId: "u1",
      email: "ada@example.com",
      role,
      sessionId: "s1",
    });
  }

  function search(value: string) {
    return request(app.getHttpServer() as never)
      .get("/api/v1/people")
      .query({ search: value })
      .set("Cookie", "sid=raw");
  }

  it("rejects an anonymous caller with 401", async () => {
    sessions.authenticate.mockResolvedValue(null);

    const res = await search("ada");

    expect(res.status).toBe(401);
    expect(people.search).not.toHaveBeenCalled();
  });

  it("lets a regular user search", async () => {
    signInAs("USER");

    const res = await search("ada");

    expect(res.status).toBe(200);
    expect(people.search).toHaveBeenCalledWith("u1", { search: "ada" });
  });

  it("rejects a short search with 422", async () => {
    signInAs("USER");

    const res = await search(" a ");

    expect(res.status).toBe(422);
    expect((res.body as { code?: string }).code).toBe(ErrorCode.VALIDATION_FAILED);
    expect(people.search).not.toHaveBeenCalled();
  });
});
