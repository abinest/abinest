import { Logger } from "@nestjs/common";

import { FallbackRateLimitStore } from "../../src/rate-limit/fallback-rate-limit.store";
import { MemoryRateLimitStore } from "../../src/rate-limit/memory-rate-limit.store";
import { type RateLimitStore } from "../../src/rate-limit/rate-limit.types";

describe("FallbackRateLimitStore", () => {
  const bucket = { key: "account", limit: 2, windowMs: 60_000 };
  let down: boolean;
  let primary: MemoryRateLimitStore;
  let fallback: MemoryRateLimitStore;
  let store: FallbackRateLimitStore;
  let warn: jest.SpyInstance;

  const reached = <T>(operation: () => Promise<T>): Promise<T> =>
    down ? Promise.reject(new Error("connection refused")) : operation();

  beforeEach(() => {
    down = false;
    primary = new MemoryRateLimitStore();
    fallback = new MemoryRateLimitStore();
    const flaky: RateLimitStore = {
      consume: (buckets) => reached(() => primary.consume(buckets)),
      refund: (ticket) => reached(() => primary.refund(ticket)),
      clear: (key) => reached(() => primary.clear(key)),
    };
    store = new FallbackRateLimitStore(flaky, fallback);
    warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    warn.mockRestore();
  });

  async function ticket() {
    const decision = await store.consume([bucket]);
    if (!decision.allowed) {
      throw new Error("rejected");
    }
    return decision.ticket;
  }

  it("keeps limiting in memory while Redis is down and warns once per outage", async () => {
    down = true;
    await ticket();
    await ticket();
    await expect(store.consume([bucket])).resolves.toMatchObject({ allowed: false });
    expect(warn).toHaveBeenCalledTimes(1);

    down = false;
    await ticket();
    down = true;
    await store.consume([bucket]);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("refunds to the store that counted the attempt", async () => {
    await ticket();
    down = true;
    const fromFallback = await ticket();
    down = false;
    await store.refund(fromFallback);

    expect(fallback.size).toBe(0);
    expect(primary.size).toBe(1);
  });

  it("does not move a refund to memory when Redis fails", async () => {
    down = true;
    await ticket();
    down = false;
    const fromPrimary = await ticket();
    down = true;

    await expect(store.refund(fromPrimary)).resolves.toBeUndefined();
    expect(fallback.size).toBe(1);
    expect(primary.size).toBe(1);
  });

  it("clears both stores", async () => {
    await ticket();
    down = true;
    await ticket();
    down = false;
    await store.clear(bucket.key);

    expect(primary.size).toBe(0);
    expect(fallback.size).toBe(0);
  });
});
