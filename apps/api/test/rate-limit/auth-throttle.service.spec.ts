import { createHash } from "node:crypto";

import { systemSettingDefaults, type SystemSettingValues } from "@abinest/contracts";

import { type AppConfigService } from "../../src/config/app-config.service";
import { AuthThrottle, type AuthAttempt } from "../../src/rate-limit/auth-throttle.service";
import { MemoryRateLimitStore } from "../../src/rate-limit/memory-rate-limit.store";
import { type SystemSettingsService } from "../../src/system-settings/system-settings.service";
import { mockDeriveKey } from "../config/mock-derive-key";

const MINUTE_MS = 60_000;
const EMAIL = "user@example.com";
const IP = "192.0.2.1";

describe("AuthThrottle", () => {
  let time: number;
  let security: SystemSettingValues<"security">;
  let store: MemoryRateLimitStore;
  let throttle: AuthThrottle;

  beforeEach(() => {
    time = 1_000_000;
    security = systemSettingDefaults("security");
    store = new MemoryRateLimitStore({ now: () => time });
    throttle = new AuthThrottle(
      store,
      { get: () => security } as unknown as SystemSettingsService,
      { deriveKey: mockDeriveKey("throttle-secret") } as AppConfigService,
    );
  });

  const signIn = (email = EMAIL, ip: string | null = IP) =>
    throttle.reserveSignIn(email, ip ?? undefined);

  async function attempt(decision: ReturnType<typeof signIn>): Promise<AuthAttempt> {
    const result = await decision;
    if (!result.allowed) {
      throw new Error(`rejected for ${result.retryAfterMs} ms`);
    }
    return result.attempt;
  }

  async function failSignIns(count: number, ip: (index: number) => string | null = () => IP) {
    for (let index = 0; index < count; index += 1) {
      await attempt(signIn(EMAIL, ip(index)));
    }
  }

  const spread = (index: number) => `198.51.100.${Math.floor(index / 5)}`;

  it("blocks a pair for the lockout duration and leaves other addresses alone", async () => {
    await failSignIns(5);

    await expect(signIn()).resolves.toEqual({ allowed: false, retryAfterMs: 15 * MINUTE_MS });
    await expect(signIn(EMAIL, "192.0.2.2")).resolves.toMatchObject({ allowed: true });
    time += 15 * MINUTE_MS;
    await expect(signIn()).resolves.toMatchObject({ allowed: true });
  });

  it("caps an account across addresses at 100 attempts per hour", async () => {
    await failSignIns(100, spread);

    await expect(signIn()).resolves.toMatchObject({ allowed: false });
    await expect(signIn("other@example.com")).resolves.toMatchObject({ allowed: true });
  });

  it("clears the pair on success but only gives back its own hourly attempt", async () => {
    security.maxFailedLoginsPerIp = 20;
    await failSignIns(99, spread);
    await (await attempt(signIn())).succeed();

    await attempt(signIn());
    await expect(signIn()).resolves.toMatchObject({ allowed: false });
  });

  it("counts every attempt per address across accounts", async () => {
    security.maxFailedLoginsPerIp = 20;
    for (let index = 0; index < 19; index += 1) {
      await attempt(signIn(`user${index}@example.com`));
    }
    await (await attempt(signIn())).succeed();
    await attempt(signIn("last@example.com"));

    await expect(signIn("next@example.com")).resolves.toMatchObject({ allowed: false });
  });

  it("gives everything back when the password was never checked", async () => {
    await (await attempt(signIn())).release();

    expect(store.size).toBe(0);
  });

  it("counts an email the same in any case", async () => {
    await failSignIns(5);

    await expect(signIn("User@Example.COM")).resolves.toMatchObject({ allowed: false });
  });

  it("keeps the email and its unkeyed hash out of the keys", async () => {
    const consume = jest.spyOn(store, "consume");
    await signIn();

    const keys = consume.mock.calls[0][0].map((bucket) => bucket.key).join(" ");
    expect(keys).not.toContain(EMAIL);
    expect(keys).not.toContain(createHash("sha256").update(EMAIL).digest("hex"));
  });

  it.each([
    ["an IPv6 /64", "2001:db8::1", "2001:db8::2"],
    ["a mapped IPv4 address", "192.0.2.9", "::ffff:192.0.2.9"],
    ["a missing address", null, "garbage"],
  ])("shares counters for %s", async (_label, first, second) => {
    await failSignIns(5, () => first);

    await expect(signIn(EMAIL, second)).resolves.toMatchObject({ allowed: false });
  });

  it("applies a changed setting to the next attempt", async () => {
    await failSignIns(5);
    security.maxFailedLogins = 10;

    await expect(signIn()).resolves.toMatchObject({ allowed: true });
  });

  it("limits registrations per address per hour", async () => {
    for (let index = 0; index < 5; index += 1) {
      await attempt(throttle.reserveRegistration(IP));
    }

    await expect(throttle.reserveRegistration(IP)).resolves.toEqual({
      allowed: false,
      retryAfterMs: 60 * MINUTE_MS,
    });
    await expect(throttle.reserveRegistration("192.0.2.2")).resolves.toMatchObject({
      allowed: true,
    });
  });

  it("blocks and then clears password changes per user", async () => {
    for (let index = 0; index < 4; index += 1) {
      await attempt(throttle.reservePasswordChange("user-1"));
    }
    await (await attempt(throttle.reservePasswordChange("user-1"))).succeed();

    for (let index = 0; index < 5; index += 1) {
      await attempt(throttle.reservePasswordChange("user-1"));
    }
    await expect(throttle.reservePasswordChange("user-1")).resolves.toMatchObject({
      allowed: false,
    });
    await expect(throttle.reservePasswordChange("user-2")).resolves.toMatchObject({
      allowed: true,
    });
  });

  it("caps password changes per hour although each block has run out", async () => {
    security.maxFailedPasswordChanges = 10;
    security.lockoutMinutes = 5;
    for (let block = 0; block < 10; block += 1) {
      for (let index = 0; index < 10; index += 1) {
        await attempt(throttle.reservePasswordChange("user-1"));
      }
      time += 5 * MINUTE_MS;
    }

    await expect(throttle.reservePasswordChange("user-1")).resolves.toMatchObject({
      allowed: false,
    });
  });
});
