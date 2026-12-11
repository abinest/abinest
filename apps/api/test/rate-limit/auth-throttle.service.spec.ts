import { createHash } from "node:crypto";

import { ErrorCode, systemSettingDefaults, type SystemSettingValues } from "@abinest/contracts";

import { type AppConfigService } from "../../src/config/app-config.service";
import { AuthThrottle } from "../../src/rate-limit/auth-throttle.service";
import { MemoryRateLimitStore } from "../../src/rate-limit/memory-rate-limit.store";
import { type SystemSettingsService } from "../../src/system-settings/system-settings.service";
import { mockDeriveKey } from "../config/mock-derive-key";

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const EMAIL = "user@example.com";
const IP = "192.0.2.1";
const LIMITED = { code: ErrorCode.RATE_LIMITED };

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

  async function failSignIns(count: number, ip: (index: number) => string | null = () => IP) {
    for (let index = 0; index < count; index += 1) {
      await signIn(EMAIL, ip(index));
    }
  }

  const spread = (index: number) => `198.51.100.${Math.floor(index / 5)}`;

  it("blocks a pair for the lockout duration and leaves other addresses alone", async () => {
    await failSignIns(5);

    await expect(signIn()).rejects.toMatchObject({ ...LIMITED, retryAfterSeconds: 900 });
    await expect(signIn(EMAIL, "192.0.2.2")).resolves.toBeDefined();
    time += 15 * MINUTE_MS;
    await expect(signIn()).resolves.toBeDefined();
  });

  it("caps an account across addresses at 100 attempts per hour", async () => {
    await failSignIns(100, spread);

    await expect(signIn()).rejects.toMatchObject(LIMITED);
    await expect(signIn("other@example.com")).resolves.toBeDefined();
  });

  it("clears the pair on success but only gives back its own hourly attempt", async () => {
    await failSignIns(99, spread);
    await (await signIn()).succeed();

    await signIn();
    await expect(signIn()).rejects.toMatchObject(LIMITED);
  });

  it("counts every attempt per address across accounts", async () => {
    security.maxFailedLoginsPerIp = 20;
    for (let index = 0; index < 19; index += 1) {
      await signIn(`user${index}@example.com`);
    }
    await (await signIn()).succeed();
    await signIn("last@example.com");

    await expect(signIn("next@example.com")).rejects.toMatchObject(LIMITED);
  });

  it("gives everything back when the password was never checked", async () => {
    await (await signIn()).release();

    expect(store.size).toBe(0);
  });

  it("counts an email the same in any case", async () => {
    await failSignIns(5);

    await expect(signIn("User@Example.COM")).rejects.toMatchObject(LIMITED);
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

    await expect(signIn(EMAIL, second)).rejects.toMatchObject(LIMITED);
  });

  it("applies a changed setting to the next attempt", async () => {
    await failSignIns(5);
    security.maxFailedLogins = 10;

    await expect(signIn()).resolves.toBeDefined();
  });

  it("limits registrations per address per hour", async () => {
    for (let index = 0; index < 5; index += 1) {
      await throttle.reserveRegistration(IP);
    }

    await expect(throttle.reserveRegistration(IP)).rejects.toMatchObject({
      ...LIMITED,
      retryAfterSeconds: 3600,
    });
    await expect(throttle.reserveRegistration("192.0.2.2")).resolves.toBeDefined();
  });

  it("blocks and then clears password changes per user", async () => {
    for (let index = 0; index < 4; index += 1) {
      await throttle.reservePasswordChange("user-1");
    }
    await (await throttle.reservePasswordChange("user-1")).succeed();

    for (let index = 0; index < 5; index += 1) {
      await throttle.reservePasswordChange("user-1");
    }
    await expect(throttle.reservePasswordChange("user-1")).rejects.toMatchObject(LIMITED);
    await expect(throttle.reservePasswordChange("user-2")).resolves.toBeDefined();
  });

  it("caps password changes per hour although each block has run out", async () => {
    security.maxFailedPasswordChanges = 10;
    security.lockoutMinutes = 5;
    for (let block = 0; block < 10; block += 1) {
      for (let index = 0; index < 10; index += 1) {
        await throttle.reservePasswordChange("user-1");
      }
      time += 5 * MINUTE_MS;
    }

    await expect(throttle.reservePasswordChange("user-1")).rejects.toMatchObject(LIMITED);
  });

  async function failCodes(count: number, reserve: () => Promise<unknown>) {
    for (let index = 0; index < count; index += 1) {
      await reserve();
    }
  }

  const reset = (email = EMAIL) => throttle.reservePasswordReset(email);
  const verify = (userId = "user-1") => throttle.reserveEmailVerification(userId);

  it("caps password reset codes at 10 attempts per address for 24 hours", async () => {
    await failCodes(10, reset);

    await expect(reset()).rejects.toMatchObject({ ...LIMITED, retryAfterSeconds: 86_400 });
    await expect(reset("other@example.com")).resolves.toBeDefined();
    time += DAY_MS;
    await expect(reset()).resolves.toBeDefined();
  });

  it("counts a reset address the same in any case", async () => {
    await failCodes(10, reset);

    await expect(reset("User@Example.COM")).rejects.toMatchObject(LIMITED);
  });

  it("keeps the email and its unkeyed hash out of the reset key", async () => {
    const consume = jest.spyOn(store, "consume");
    await reset();

    const [{ key }] = consume.mock.calls[0][0];
    expect(key).not.toContain(EMAIL);
    expect(key).not.toContain(createHash("sha256").update(EMAIL).digest("hex"));
  });

  it("caps verification codes per user and apart from password reset", async () => {
    await failCodes(10, reset);
    await failCodes(10, verify);

    await expect(verify()).rejects.toMatchObject({ ...LIMITED, retryAfterSeconds: 86_400 });
    await expect(verify("user-2")).resolves.toBeDefined();
  });

  it("gives back only the code attempt that succeeded", async () => {
    await failCodes(9, reset);
    await (await reset()).succeed();

    await reset();
    await expect(reset()).rejects.toMatchObject(LIMITED);
  });
});
