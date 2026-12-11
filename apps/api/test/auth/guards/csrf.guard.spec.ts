import { ErrorCode } from "@abinest/contracts";
import { Reflector } from "@nestjs/core";

import { createCsrfToken } from "../../../src/auth/csrf";
import { SkipCsrf } from "../../../src/auth/decorators/skip-csrf.decorator";
import { CsrfGuard } from "../../../src/auth/guards/csrf.guard";
import { deriveSecretKey } from "../../../src/config/derive-key";
import { encodeSearchCursor } from "../../../src/search/search-cursor";
import { mockDeriveKey } from "../../config/mock-derive-key";

class Routes {
  protected(): void {}

  @SkipCsrf()
  exempt(): void {}
}

@SkipCsrf()
class ExemptController {
  handle(): void {}
}

function createContext(partial: {
  method: string;
  origin?: string;
  referer?: string;
  host?: string;
  csrfCookie?: string;
  csrfHeader?: string;
  handler?: () => void;
  controller?: new () => unknown;
}) {
  const req = {
    method: partial.method,
    headers: {
      origin: partial.origin,
      referer: partial.referer,
      host: partial.host ?? "localhost:3000",
      "x-csrf-token": partial.csrfHeader,
    },
    cookies: partial.csrfCookie ? { csrf: partial.csrfCookie } : {},
  };
  return {
    getHandler: () => partial.handler ?? Routes.prototype.protected,
    getClass: () => partial.controller ?? Routes,
    switchToHttp: () => ({
      getRequest: () => req,
    }),
  };
}

describe("CsrfGuard", () => {
  const secret = "x".repeat(32);
  const config = {
    deriveKey: mockDeriveKey(secret),
    corsOrigins: ["http://localhost:5173"],
    isProduction: false,
  };
  const reflector = new Reflector();
  const guard = new CsrfGuard(config as never, reflector);

  it("lets a decorated POST through without any CSRF token or allowed origin", () => {
    const bypass = [
      { handler: Routes.prototype.exempt },
      { controller: ExemptController, handler: ExemptController.prototype.handle },
    ];

    for (const route of bypass) {
      expect(
        guard.canActivate(
          createContext({ method: "POST", origin: "https://evil.example", ...route }) as never,
        ),
      ).toBe(true);
    }
  });

  it("still requires CSRF on an undecorated route of the same controller", () => {
    expect(() =>
      guard.canActivate(
        createContext({
          method: "POST",
          origin: "http://localhost:5173",
          handler: Routes.prototype.protected,
        }) as never,
      ),
    ).toThrow(expect.objectContaining({ code: ErrorCode.FORBIDDEN }) as Error);
  });

  it("allows GET without a CSRF header", () => {
    expect(guard.canActivate(createContext({ method: "GET" }) as never)).toBe(true);
  });

  it("rejects POST without a CSRF header", () => {
    try {
      guard.canActivate(
        createContext({
          method: "POST",
          origin: "http://localhost:5173",
        }) as never,
      );
      fail("expected FORBIDDEN");
    } catch (error) {
      expect(error).toMatchObject({ code: ErrorCode.FORBIDDEN });
    }
  });

  it("rejects POST from a foreign origin", () => {
    const token = createCsrfToken(deriveSecretKey(secret, "csrf"));
    try {
      guard.canActivate(
        createContext({
          method: "POST",
          origin: "https://evil.example",
          csrfCookie: token,
          csrfHeader: token,
        }) as never,
      );
      fail("expected FORBIDDEN");
    } catch (error) {
      expect(error).toMatchObject({ code: ErrorCode.FORBIDDEN });
    }
  });

  it("rejects a search cursor sent as the CSRF pair", () => {
    const cursor = encodeSearchCursor(deriveSecretKey(secret, "search-cursor"), {
      kind: "people",
      score: 1,
      id: "user-1",
      q: "ada",
    });

    expect(() =>
      guard.canActivate(
        createContext({
          method: "POST",
          origin: "http://localhost:5173",
          csrfCookie: cursor,
          csrfHeader: cursor,
        }) as never,
      ),
    ).toThrow(expect.objectContaining({ code: ErrorCode.FORBIDDEN }) as Error);
  });

  it("allows POST with a matching CSRF pair and allowed origin", () => {
    const token = createCsrfToken(deriveSecretKey(secret, "csrf"));
    expect(
      guard.canActivate(
        createContext({
          method: "POST",
          origin: "http://localhost:5173",
          csrfCookie: token,
          csrfHeader: token,
        }) as never,
      ),
    ).toBe(true);
  });

  it("allows POST from the panel origin when the CORS allowlist is empty in non-prod", () => {
    const token = createCsrfToken(deriveSecretKey(secret, "csrf"));
    const openGuard = new CsrfGuard(
      { deriveKey: mockDeriveKey(secret), corsOrigins: [], isProduction: false } as never,
      reflector,
    );
    expect(
      openGuard.canActivate(
        createContext({
          method: "POST",
          origin: "http://localhost:5173",
          host: "localhost:3000",
          csrfCookie: token,
          csrfHeader: token,
        }) as never,
      ),
    ).toBe(true);
  });
});
