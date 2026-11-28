import { Body, Controller, type INestApplication, Post } from "@nestjs/common";
import { type NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import { ZodValidationPipe } from "nestjs-zod";
import request from "supertest";

import { registerWebhookBodyParser } from "../../src/common/webhook-body-parser";

const received = jest.fn<void, [unknown]>();

@Controller()
class EchoController {
  @Post("echo")
  echo(@Body() body: unknown): void {
    received(body);
  }
}

describe("registerWebhookBodyParser", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ controllers: [EchoController] }).compile();
    const express = moduleRef.createNestApplication<NestExpressApplication>();
    registerWebhookBodyParser(express);
    express.useGlobalPipes(new ZodValidationPipe());
    app = express;
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    received.mockClear();
  });

  function post(contentType: string, payload: string) {
    return request(app.getHttpServer() as never)
      .post("/echo")
      .set("Content-Type", contentType)
      .send(payload);
  }

  it("hands a webhook body to the handler as the exact bytes", async () => {
    const payload = '{ "event": "room_finished",\n  "room": { "name": "call_é" } }';

    await post("application/webhook+json", payload).expect(201);

    const [[body]] = received.mock.calls as [[unknown]];
    expect(Buffer.isBuffer(body)).toBe(true);
    expect((body as Buffer).equals(Buffer.from(payload, "utf8"))).toBe(true);
  });

  it("still parses JSON bodies into objects", async () => {
    await post("application/json", '{"muted":true}').expect(201);

    expect(received).toHaveBeenCalledWith({ muted: true });
  });
});
