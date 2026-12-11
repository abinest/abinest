import { once } from "node:events";
import { resolve } from "node:path";

import { config as loadEnv } from "dotenv";
import { type Redis } from "ioredis";

import { REDIS_KEY_PREFIX, RedisRateLimitStore } from "../../src/rate-limit/redis-rate-limit.store";

import { describeRateLimitStore } from "./rate-limit-store.suite";

loadEnv({ path: resolve(__dirname, "../../.env"), quiet: true });

const redisUrl = process.env.REDIS_URL?.trim() ?? "";
const describeRedis = redisUrl.length > 0 ? describe : describe.skip;

describeRedis("RedisRateLimitStore", () => {
  jest.setTimeout(30_000);

  let client: Redis;
  let store: RedisRateLimitStore;

  beforeAll(async () => {
    client = RedisRateLimitStore.createClient(redisUrl);
    await once(client, "ready");
    store = new RedisRateLimitStore(client);
  });

  afterAll(() => {
    client.disconnect();
  });

  describeRateLimitStore({
    store: () => store,
    advance: (ms) => new Promise((done) => setTimeout(done, ms)),
  });

  it("prefixes its keys", async () => {
    const key = `prefix:${Date.now()}`;
    await store.consume([{ key, limit: 1, windowMs: 1000 }]);

    await expect(client.get(REDIS_KEY_PREFIX + key)).resolves.toBe("1");
  });
});
