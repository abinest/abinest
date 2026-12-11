import { Logger } from "@nestjs/common";

import { type FallbackRateLimitStore } from "../../src/rate-limit/fallback-rate-limit.store";
import { MemoryRateLimitStore } from "../../src/rate-limit/memory-rate-limit.store";
import { createRateLimitStore } from "../../src/rate-limit/rate-limit-store.factory";

describe("createRateLimitStore", () => {
  it("counts in memory without REDIS_URL", () => {
    expect(createRateLimitStore(undefined)).toBeInstanceOf(MemoryRateLimitStore);
  });

  it("keeps limiting when nothing answers at REDIS_URL", async () => {
    const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const store = createRateLimitStore("redis://127.0.0.1:1") as FallbackRateLimitStore;
    const bucket = { key: "account", limit: 1, windowMs: 60_000 };

    await expect(store.consume([bucket])).resolves.toMatchObject({ allowed: true });
    await expect(store.consume([bucket])).resolves.toMatchObject({ allowed: false });
    expect(warn).toHaveBeenCalledTimes(1);

    await store.onModuleDestroy();
    warn.mockRestore();
  });
});
