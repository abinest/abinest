import { effectiveExpiresAt, expiresAtFor, joinTokenStatus } from "../../src/projects/join-token";

const now = new Date("2026-06-01T12:00:00.000Z");
const DAY_MS = 86_400_000;
const daysAgo = (days: number) => new Date(now.getTime() - days * DAY_MS);

describe("expiresAtFor", () => {
  it("stores no expiry for unlimited", () => {
    expect(expiresAtFor("unlimited", now)).toBeNull();
  });

  it("adds one hour, one day, seven days, and thirty days", () => {
    expect(expiresAtFor("1h", now)?.toISOString()).toBe("2026-06-01T13:00:00.000Z");
    expect(expiresAtFor("1d", now)?.toISOString()).toBe("2026-06-02T12:00:00.000Z");
    expect(expiresAtFor("7d", now)?.toISOString()).toBe("2026-06-08T12:00:00.000Z");
    expect(expiresAtFor("30d", now)?.toISOString()).toBe("2026-07-01T12:00:00.000Z");
  });
});

describe("effectiveExpiresAt", () => {
  it("keeps the stored expiry without a limit", () => {
    const expiresAt = expiresAtFor("30d", now);
    expect(effectiveExpiresAt({ createdAt: now, expiresAt }, "unlimited")).toEqual(expiresAt);
    expect(effectiveExpiresAt({ createdAt: now, expiresAt: null }, "unlimited")).toBeNull();
  });

  it("counts the limit from the creation time", () => {
    const createdAt = daysAgo(2);
    expect(effectiveExpiresAt({ createdAt, expiresAt: null }, "7d")).toEqual(
      new Date(createdAt.getTime() + 7 * DAY_MS),
    );
    expect(
      effectiveExpiresAt({ createdAt, expiresAt: expiresAtFor("30d", createdAt) }, "7d"),
    ).toEqual(new Date(createdAt.getTime() + 7 * DAY_MS));
  });

  it("keeps a shorter stored expiry", () => {
    const createdAt = new Date(now.getTime() - 30 * 60 * 1000);
    const expiresAt = expiresAtFor("1h", createdAt);
    expect(effectiveExpiresAt({ createdAt, expiresAt }, "7d")).toEqual(expiresAt);
  });
});

describe("joinTokenStatus", () => {
  const status = (
    token: { revokedAt?: Date | null; expiresAt?: Date | null; createdAt?: Date },
    max: "unlimited" | "7d" = "unlimited",
  ) => joinTokenStatus({ revokedAt: null, expiresAt: null, createdAt: now, ...token }, now, max);

  it("is revoked when a revoke time is set, even if the expiry has passed", () => {
    expect(
      status({
        revokedAt: new Date("2026-06-01T11:00:00.000Z"),
        expiresAt: new Date("2026-05-01T00:00:00.000Z"),
      }),
    ).toBe("revoked");
  });

  it("is expired when the expiry is at or before now", () => {
    expect(status({ expiresAt: now })).toBe("expired");
    expect(status({ expiresAt: new Date("2026-06-01T11:59:00.000Z") })).toBe("expired");
  });

  it("is active when it is not revoked and has no expiry or a future expiry", () => {
    expect(status({})).toBe("active");
    expect(status({ expiresAt: new Date("2026-06-01T12:00:01.000Z") })).toBe("active");
  });

  it("expires a token once the limit has passed, and restores it when relaxed", () => {
    const old = { createdAt: daysAgo(10) };
    expect(status(old, "7d")).toBe("expired");
    expect(status({ createdAt: daysAgo(7) }, "7d")).toBe("expired");
    expect(status({ createdAt: daysAgo(2) }, "7d")).toBe("active");
    expect(status(old, "unlimited")).toBe("active");
    expect(status({ ...old, revokedAt: now }, "unlimited")).toBe("revoked");
  });
});
