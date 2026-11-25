import {
  CSRF_COOKIE,
  SID_COOKIE,
  clearAuthCookies,
  clearCsrfCookie,
  clearSidCookie,
  cookieSecureFlag,
  setCsrfCookie,
  setSidCookie,
} from "../../src/auth/auth-cookies";

function mockResponse() {
  const cookies: { name: string; value: string; options: Record<string, unknown> }[] = [];
  const cleared: { name: string; options: Record<string, unknown> }[] = [];
  return {
    cookies,
    cleared,
    cookie(name: string, value: string, options: Record<string, unknown>) {
      cookies.push({ name, value, options });
    },
    clearCookie(name: string, options: Record<string, unknown>) {
      cleared.push({ name, options });
    },
  };
}

describe("auth-cookies", () => {
  it("enables Secure in production even on HTTP", () => {
    expect(cookieSecureFlag({ isProduction: true, requestSecure: false })).toBe(true);
  });

  it("enables Secure on HTTPS outside production", () => {
    expect(cookieSecureFlag({ isProduction: false, requestSecure: true })).toBe(true);
  });

  it("disables Secure on HTTP in development", () => {
    expect(cookieSecureFlag({ isProduction: false, requestSecure: false })).toBe(false);
  });

  it("sets sid as HttpOnly Lax Path=/", () => {
    const res = mockResponse();
    setSidCookie(res as never, "raw-sid", { secure: true, maxAgeMs: 1000 });
    expect(res.cookies).toEqual([
      {
        name: SID_COOKIE,
        value: "raw-sid",
        options: {
          httpOnly: true,
          sameSite: "lax",
          path: "/",
          secure: true,
          maxAge: 1000,
        },
      },
    ]);
  });

  it("sets csrf as readable Lax Path=/", () => {
    const res = mockResponse();
    setCsrfCookie(res as never, "csrf-token", { secure: false, maxAgeMs: 2000 });
    expect(res.cookies).toEqual([
      {
        name: CSRF_COOKIE,
        value: "csrf-token",
        options: {
          httpOnly: false,
          sameSite: "lax",
          path: "/",
          secure: false,
          maxAge: 2000,
        },
      },
    ]);
  });

  it("clears both auth cookies without a Domain attribute", () => {
    const res = mockResponse();
    clearAuthCookies(res as never, true);
    expect(res.cleared.map((c) => c.name).sort()).toEqual([CSRF_COOKIE, SID_COOKIE].sort());
    for (const entry of res.cleared) {
      expect(entry.options).not.toHaveProperty("domain");
      expect(entry.options.path).toBe("/");
      expect(entry.options.secure).toBe(true);
    }
  });

  it("clear helpers match set flag matrix", () => {
    const res = mockResponse();
    clearSidCookie(res as never, false);
    clearCsrfCookie(res as never, false);
    expect(res.cleared[0]?.options).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      secure: false,
    });
    expect(res.cleared[1]?.options).toMatchObject({
      httpOnly: false,
      sameSite: "lax",
      secure: false,
    });
  });
});
