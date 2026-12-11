import { MemoryRateLimitStore } from "../../src/rate-limit/memory-rate-limit.store";

import { describeRateLimitStore } from "./rate-limit-store.suite";

describe("MemoryRateLimitStore", () => {
  let time = 1_000_000;
  const now = () => time;
  let store: MemoryRateLimitStore;
  const bucket = (key: string) => ({ key, limit: 1, windowMs: 1000 });

  beforeEach(() => {
    store = new MemoryRateLimitStore({ now });
  });

  describeRateLimitStore({
    store: () => store,
    advance: (ms) => {
      time += ms;
      return Promise.resolve();
    },
  });

  it("evicts the oldest key when it is full", async () => {
    const small = new MemoryRateLimitStore({ now, maxKeys: 2 });
    await small.consume([bucket("first")]);
    await small.consume([bucket("second")]);
    await small.consume([bucket("third")]);

    expect(small.size).toBe(2);
    await expect(small.consume([bucket("second")])).resolves.toMatchObject({ allowed: false });
    await expect(small.consume([bucket("first")])).resolves.toMatchObject({ allowed: true });
  });

  it("sweeps expired keys", async () => {
    await store.consume([bucket("stale")]);
    time += 120_000;
    await store.consume([bucket("fresh")]);

    expect(store.size).toBe(1);
  });
});
