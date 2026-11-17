import { expiresAtFor, joinTokenStatus } from "../../src/projects/join-token";

const now = new Date("2026-06-01T12:00:00.000Z");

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

describe("joinTokenStatus", () => {
  it("is revoked when a revoke time is set, even if the expiry has passed", () => {
    expect(
      joinTokenStatus(
        {
          revokedAt: new Date("2026-06-01T11:00:00.000Z"),
          expiresAt: new Date("2026-05-01T00:00:00.000Z"),
        },
        now,
      ),
    ).toBe("revoked");
  });

  it("is expired when the expiry is at or before now", () => {
    expect(joinTokenStatus({ revokedAt: null, expiresAt: now }, now)).toBe("expired");
    expect(
      joinTokenStatus({ revokedAt: null, expiresAt: new Date("2026-06-01T11:59:00.000Z") }, now),
    ).toBe("expired");
  });

  it("is active when it is not revoked and has no expiry or a future expiry", () => {
    expect(joinTokenStatus({ revokedAt: null, expiresAt: null }, now)).toBe("active");
    expect(
      joinTokenStatus({ revokedAt: null, expiresAt: new Date("2026-06-01T12:00:01.000Z") }, now),
    ).toBe("active");
  });
});
