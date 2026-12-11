export interface RateLimitBucket {
  key: string;
  limit: number;
  windowMs: number;
  /** Reaching the limit restarts the expiry with this duration. */
  blockMs?: number;
}

export interface RateLimitEntry {
  key: string;
  /** Set when this attempt started the block: the expiry to return to if it is refunded. */
  windowEndsAt?: number;
}

export interface RateLimitTicket {
  entries: RateLimitEntry[];
  /** Counted in process memory while Redis was unreachable. */
  fromFallback?: boolean;
}

export type RateLimitDecision =
  { allowed: true; ticket: RateLimitTicket } | { allowed: false; retryAfterMs: number };

export interface RateLimitStore {
  /** Counts one attempt in every bucket, or in none when any bucket is full. */
  consume(buckets: readonly RateLimitBucket[]): Promise<RateLimitDecision>;
  refund(ticket: RateLimitTicket): Promise<void>;
  clear(key: string): Promise<void>;
}
