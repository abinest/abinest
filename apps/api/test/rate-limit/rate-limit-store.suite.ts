import {
  type RateLimitBucket,
  type RateLimitStore,
  type RateLimitTicket,
} from "../../src/rate-limit/rate-limit.types";

export interface StoreHarness {
  store: () => RateLimitStore;
  advance: (ms: number) => Promise<void>;
}

export function describeRateLimitStore({ store, advance }: StoreHarness): void {
  const run = `suite:${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let test = 0;

  const bucket = (name: string, overrides: Partial<RateLimitBucket> = {}): RateLimitBucket => ({
    key: `${run}:${test}:${name}`,
    limit: 3,
    windowMs: 1000,
    ...overrides,
  });

  async function take(...buckets: RateLimitBucket[]): Promise<RateLimitTicket> {
    const decision = await store().consume(buckets);
    if (!decision.allowed) {
      throw new Error(`rejected for ${decision.retryAfterMs} ms`);
    }
    return decision.ticket;
  }

  async function retryAfter(...buckets: RateLimitBucket[]): Promise<number> {
    const decision = await store().consume(buckets);
    if (decision.allowed) {
      throw new Error("expected a rejection");
    }
    return decision.retryAfterMs;
  }

  async function allowedCount(target: RateLimitBucket, attempts: number): Promise<number> {
    const decisions = await Promise.all(
      Array.from({ length: attempts }, () => store().consume([target])),
    );
    return decisions.filter((decision) => decision.allowed).length;
  }

  beforeEach(() => {
    test += 1;
  });

  it("counts in a fixed window that starts with the first attempt", async () => {
    const target = bucket("window");
    await take(target);
    await advance(600);
    await take(target);
    await take(target);
    await expect(retryAfter(target)).resolves.toBeLessThanOrEqual(400);
    await advance(500);
    await expect(allowedCount(target, 4)).resolves.toBe(3);
  });

  it("starts the block at the attempt that reaches the limit", async () => {
    const target = bucket("block", { limit: 2, blockMs: 2000 });
    await take(target);
    await advance(600);
    await take(target);
    await advance(1000);
    await expect(retryAfter(target)).resolves.toBeGreaterThan(0);
    await advance(1100);
    await expect(allowedCount(target, 3)).resolves.toBe(2);
  });

  it("lets parallel attempts through only up to the limit", async () => {
    await expect(allowedCount(bucket("parallel", { limit: 5 }), 20)).resolves.toBe(5);
  });

  it("counts in no bucket when any bucket is full", async () => {
    const full = bucket("full", { limit: 1 });
    const open = bucket("open");
    await take(full);
    await retryAfter(full, open);
    await expect(allowedCount(open, 4)).resolves.toBe(3);
  });

  it("reports the time until every full bucket allows the attempt", async () => {
    const short = bucket("short", { limit: 1 });
    const long = bucket("long", { limit: 1, windowMs: 3000 });
    await take(short, long);
    const wait = await retryAfter(short, long);
    expect(wait).toBeGreaterThan(2000);
    expect(wait).toBeLessThanOrEqual(3000);
  });

  it("gives one attempt back on refund", async () => {
    const target = bucket("refund", { limit: 2 });
    await take(target);
    const ticket = await take(target);
    await store().refund(ticket);
    await expect(allowedCount(target, 2)).resolves.toBe(1);
  });

  it("starts the window again when the only attempt is refunded", async () => {
    const target = bucket("only");
    await store().refund(await take(target));
    await advance(600);
    await expect(allowedCount(target, 3)).resolves.toBe(3);
    await advance(600);
    await expect(retryAfter(target)).resolves.toBeGreaterThan(0);
  });

  it("lifts the block when the attempt that started it is refunded", async () => {
    const target = bucket("unblock", { limit: 2, blockMs: 4000 });
    await take(target);
    const ticket = await take(target);
    await store().refund(ticket);
    await advance(1100);
    await expect(allowedCount(target, 3)).resolves.toBe(2);
  });

  it("ignores a refund after the window has ended", async () => {
    const target = bucket("late");
    const ticket = await take(target);
    await advance(1100);
    await store().refund(ticket);
    await expect(allowedCount(target, 4)).resolves.toBe(3);
  });

  it("removes the count and the block on clear", async () => {
    const target = bucket("clear", { limit: 1, blockMs: 4000 });
    await take(target);
    await store().clear(target.key);
    await expect(allowedCount(target, 1)).resolves.toBe(1);
  });

  it("applies a changed limit to the next attempt", async () => {
    const target = bucket("limit");
    await expect(allowedCount(target, 3)).resolves.toBe(3);
    await take({ ...target, limit: 5 });
    await retryAfter({ ...target, limit: 2 });
  });
}
