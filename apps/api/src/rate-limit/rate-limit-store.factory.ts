import { FallbackRateLimitStore } from "./fallback-rate-limit.store";
import { MemoryRateLimitStore } from "./memory-rate-limit.store";
import { type RateLimitStore } from "./rate-limit.types";
import { RedisRateLimitStore } from "./redis-rate-limit.store";

export function createRateLimitStore(redisUrl: string | undefined): RateLimitStore {
  const memory = new MemoryRateLimitStore();
  if (!redisUrl) {
    return memory;
  }
  const redis = new RedisRateLimitStore(RedisRateLimitStore.createClient(redisUrl));
  return new FallbackRateLimitStore(redis, memory);
}
