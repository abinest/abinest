import { type OnModuleDestroy } from "@nestjs/common";
import Redis from "ioredis";

import {
  type RateLimitBucket,
  type RateLimitDecision,
  type RateLimitStore,
  type RateLimitTicket,
} from "./rate-limit.types";

export const REDIS_KEY_PREFIX = "abinest:ratelimit:";
const COMMAND_TIMEOUT_MS = 500;

// ARGV holds limit, windowMs and blockMs (0 for none) per key. Returns {0, retryAfterMs} when a
// bucket is full, otherwise {1, then per key the ms left of the window a block replaced, or -1}.
const CONSUME_SCRIPT = `
local retry = 0
for i, key in ipairs(KEYS) do
  if tonumber(redis.call('GET', key) or '0') >= tonumber(ARGV[i * 3 - 2]) then
    retry = math.max(retry, redis.call('PTTL', key), 1)
  end
end
if retry > 0 then
  return {0, retry}
end
local result = {1}
for i, key in ipairs(KEYS) do
  local count = redis.call('INCR', key)
  if count == 1 then
    redis.call('PEXPIRE', key, ARGV[i * 3 - 1])
  end
  local replaced = -1
  if tonumber(ARGV[i * 3]) > 0 and count >= tonumber(ARGV[i * 3 - 2]) then
    replaced = redis.call('PTTL', key)
    redis.call('PEXPIRE', key, ARGV[i * 3])
  end
  result[i + 1] = replaced
end
return result
`;

// ARGV holds per key the ms left of the window to return to, or '' to leave the expiry alone.
const REFUND_SCRIPT = `
for i, key in ipairs(KEYS) do
  if redis.call('EXISTS', key) == 1 then
    local count = redis.call('DECR', key)
    local remaining = tonumber(ARGV[i])
    if count <= 0 or (remaining and remaining <= 0) then
      redis.call('DEL', key)
    elseif remaining then
      redis.call('PEXPIRE', key, remaining)
    end
  end
end
`;

export class RedisRateLimitStore implements RateLimitStore, OnModuleDestroy {
  constructor(private readonly client: Redis) {}

  /** Fails fast during an outage instead of queueing commands until Redis returns. */
  static createClient(url: string): Redis {
    const client = new Redis(url, {
      enableOfflineQueue: false,
      commandTimeout: COMMAND_TIMEOUT_MS,
      maxRetriesPerRequest: 1,
    });
    // Commands report their own failures; without a listener ioredis prints every reconnect.
    client.on("error", () => undefined);
    return client;
  }

  async consume(buckets: readonly RateLimitBucket[]): Promise<RateLimitDecision> {
    // Safe: the script returns integers only.
    const [allowed, ...values] = (await this.client.eval(
      CONSUME_SCRIPT,
      buckets.length,
      ...buckets.map(({ key }) => REDIS_KEY_PREFIX + key),
      ...buckets.flatMap(({ limit, windowMs, blockMs }) => [limit, windowMs, blockMs ?? 0]),
    )) as number[];
    if (allowed === 0) {
      return { allowed: false, retryAfterMs: values[0] };
    }

    const now = Date.now();
    const entries = buckets.map(({ key }, index) =>
      values[index] < 0 ? { key } : { key, windowEndsAt: now + values[index] },
    );
    return { allowed: true, ticket: { entries } };
  }

  async refund(ticket: RateLimitTicket): Promise<void> {
    const now = Date.now();
    await this.client.eval(
      REFUND_SCRIPT,
      ticket.entries.length,
      ...ticket.entries.map(({ key }) => REDIS_KEY_PREFIX + key),
      ...ticket.entries.map(({ windowEndsAt }) =>
        windowEndsAt === undefined ? "" : windowEndsAt - now,
      ),
    );
  }

  async clear(key: string): Promise<void> {
    await this.client.del(REDIS_KEY_PREFIX + key);
  }

  onModuleDestroy(): void {
    this.client.disconnect();
  }
}
