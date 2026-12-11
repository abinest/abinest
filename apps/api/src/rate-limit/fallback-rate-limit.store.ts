import { Logger, type OnModuleDestroy } from "@nestjs/common";

import {
  type RateLimitBucket,
  type RateLimitDecision,
  type RateLimitStore,
  type RateLimitTicket,
} from "./rate-limit.types";

/** Counts in the fallback while the primary fails, so an outage neither blocks nor lifts limits. */
export class FallbackRateLimitStore implements RateLimitStore, OnModuleDestroy {
  private readonly logger = new Logger(FallbackRateLimitStore.name);
  private degraded = false;

  constructor(
    private readonly primary: RateLimitStore & Partial<OnModuleDestroy>,
    private readonly fallback: RateLimitStore,
  ) {}

  async consume(buckets: readonly RateLimitBucket[]): Promise<RateLimitDecision> {
    const primary = await this.attempt(() => this.primary.consume(buckets));
    if (primary) {
      return primary.value;
    }
    const decision = await this.fallback.consume(buckets);
    return decision.allowed
      ? { allowed: true, ticket: { ...decision.ticket, fromFallback: true } }
      : decision;
  }

  async refund(ticket: RateLimitTicket): Promise<void> {
    if (ticket.fromFallback) {
      await this.fallback.refund(ticket);
      return;
    }
    await this.attempt(() => this.primary.refund(ticket));
  }

  async clear(key: string): Promise<void> {
    // Both: a count made during an earlier outage must not outlive the success.
    await this.fallback.clear(key);
    await this.attempt(() => this.primary.clear(key));
  }

  async onModuleDestroy(): Promise<void> {
    await this.primary.onModuleDestroy?.();
  }

  private async attempt<T>(operation: () => Promise<T>): Promise<{ value: T } | undefined> {
    try {
      const value = await operation();
      this.degraded = false;
      return { value };
    } catch (error) {
      if (!this.degraded) {
        this.degraded = true;
        const reason = error instanceof Error ? error.message : "unknown error";
        this.logger.warn(`Redis failed, rate limits are counted in process memory: ${reason}`);
      }
      return undefined;
    }
  }
}
