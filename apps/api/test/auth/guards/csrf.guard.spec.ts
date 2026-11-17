import { ErrorCode } from "@abinest/contracts";

import { createCsrfToken } from "../../../src/auth/csrf";
import { CsrfGuard } from "../../../src/auth/guards/csrf.guard";

function createContext(partial: {
  method: string;
  origin?: string;
  referer?: string;
  host?: string;
  csrfCookie?: string;
  csrfHeader?: string;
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
    switchToHttp: () => ({
      getRequest: () => req,
    }),
  };
}

describe("CsrfGuard", () => {
  const secret = "x".repeat(32);
  const config = {
    jwtAccessSecret: secret,
    corsOrigins: ["http://localhost:5173"],
    isProduction: false,
  };
  const guard = new CsrfGuard(config as never);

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
    const token = createCsrfToken(secret);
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

  it("allows POST with a matching CSRF pair and allowed origin", () => {
    const token = createCsrfToken(secret);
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
    const token = createCsrfToken(secret);
    const openGuard = new CsrfGuard({
      jwtAccessSecret: secret,
      corsOrigins: [],
      isProduction: false,
    } as never);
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
