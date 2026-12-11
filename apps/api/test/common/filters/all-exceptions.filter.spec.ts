import { ErrorCode } from "@abinest/contracts";
import { type ArgumentsHost } from "@nestjs/common";

import { AppException } from "../../../src/common/errors/app.exception";
import { AllExceptionsFilter } from "../../../src/common/filters/all-exceptions.filter";

describe("AllExceptionsFilter Retry-After", () => {
  function headersFor(exception: unknown): Record<string, unknown> {
    const headers: Record<string, unknown> = {};
    const response = {
      setHeader: (name: string, value: unknown) => {
        headers[name] = value;
      },
      status: () => response,
      type: () => response,
      json: () => response,
    };
    const request = { originalUrl: "/api/v1/auth/login", headers: {} };
    new AllExceptionsFilter().catch(exception, {
      switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }),
    } as unknown as ArgumentsHost);
    return headers;
  }

  it.each([
    [600, 600],
    [4.2, 5],
    [0.001, 1],
    [0, 1],
  ])("sends %p seconds as %p", (retryAfterSeconds, header) => {
    const exception = new AppException(ErrorCode.RATE_LIMITED, { retryAfterSeconds });

    expect(headersFor(exception)).toMatchObject({ "Retry-After": header });
  });

  it("sends no header without a retry time", () => {
    expect(headersFor(new AppException(ErrorCode.RATE_LIMITED))).not.toHaveProperty("Retry-After");
  });
});
