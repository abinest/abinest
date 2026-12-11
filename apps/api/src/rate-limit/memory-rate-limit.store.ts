import {
  type RateLimitBucket,
  type RateLimitDecision,
  type RateLimitEntry,
  type RateLimitStore,
  type RateLimitTicket,
} from "./rate-limit.types";

const MAX_KEYS = 50_000;
const SWEEP_INTERVAL_MS = 60_000;

interface Counter {
  count: number;
  expiresAt: number;
}

export class MemoryRateLimitStore implements RateLimitStore {
  private readonly counters = new Map<string, Counter>();
  private readonly maxKeys: number;
  private readonly now: () => number;
  private nextSweepAt = 0;

  constructor(options: { maxKeys?: number; now?: () => number } = {}) {
    this.maxKeys = options.maxKeys ?? MAX_KEYS;
    this.now = options.now ?? Date.now;
  }

  get size(): number {
    return this.counters.size;
  }

  consume(buckets: readonly RateLimitBucket[]): Promise<RateLimitDecision> {
    const now = this.now();
    this.sweep(now);

    let retryAfterMs = 0;
    for (const { key, limit } of buckets) {
      const counter = this.live(key, now);
      if (counter && counter.count >= limit) {
        retryAfterMs = Math.max(retryAfterMs, counter.expiresAt - now);
      }
    }
    if (retryAfterMs > 0) {
      return Promise.resolve({ allowed: false, retryAfterMs });
    }

    const entries = buckets.map((bucket) => this.increment(bucket, now));
    return Promise.resolve({ allowed: true, ticket: { entries } });
  }

  refund(ticket: RateLimitTicket): Promise<void> {
    const now = this.now();
    for (const { key, windowEndsAt } of ticket.entries) {
      const counter = this.live(key, now);
      if (!counter) {
        continue;
      }
      counter.count -= 1;
      counter.expiresAt = windowEndsAt ?? counter.expiresAt;
      if (counter.count <= 0 || counter.expiresAt <= now) {
        this.counters.delete(key);
      }
    }
    return Promise.resolve();
  }

  clear(key: string): Promise<void> {
    this.counters.delete(key);
    return Promise.resolve();
  }

  private increment(
    { key, limit, windowMs, blockMs }: RateLimitBucket,
    now: number,
  ): RateLimitEntry {
    const counter = this.live(key, now) ?? this.insert(key, now + windowMs);
    counter.count += 1;
    if (blockMs === undefined || counter.count < limit) {
      return { key };
    }
    const windowEndsAt = counter.expiresAt;
    counter.expiresAt = now + blockMs;
    return { key, windowEndsAt };
  }

  private live(key: string, now: number): Counter | undefined {
    const counter = this.counters.get(key);
    if (counter && counter.expiresAt <= now) {
      this.counters.delete(key);
      return undefined;
    }
    return counter;
  }

  private insert(key: string, expiresAt: number): Counter {
    while (this.counters.size >= this.maxKeys) {
      // A Map iterates in insertion order, so the first key is the oldest.
      const [oldest] = this.counters.keys();
      this.counters.delete(oldest);
    }
    const counter = { count: 0, expiresAt };
    this.counters.set(key, counter);
    return counter;
  }

  private sweep(now: number): void {
    if (now < this.nextSweepAt) {
      return;
    }
    this.nextSweepAt = now + SWEEP_INTERVAL_MS;
    for (const [key, counter] of this.counters) {
      if (counter.expiresAt <= now) {
        this.counters.delete(key);
      }
    }
  }
}
