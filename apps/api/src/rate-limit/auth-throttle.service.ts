import { createHmac } from "node:crypto";

import { ErrorCode } from "@abinest/contracts";
import { Inject, Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { AppConfigService } from "../config/app-config.service";
import { SystemSettingsService } from "../system-settings/system-settings.service";

import { normalizeClientAddress } from "./client-address";
import { RATE_LIMIT_STORE } from "./rate-limit.constants";
import { type RateLimitBucket, type RateLimitStore } from "./rate-limit.types";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
// OWASP ASVS 4.0.3, 2.2.1. Not a setting, so no admin value can exceed it.
const ACCOUNT_HOURLY_CAP = 100;
// A code has only 10^6 values and a new one can be requested every minute, so the cap spans codes.
const EMAIL_CODE_DAILY_CAP = 10;

export interface AuthAttempt {
  /** The password or code was right: forget the lockout count and give the windowed attempts back. */
  succeed(): Promise<void>;
  /** The password or code was never checked: give everything back. */
  release(): Promise<void>;
}

@Injectable()
export class AuthThrottle {
  constructor(
    @Inject(RATE_LIMIT_STORE) private readonly store: RateLimitStore,
    private readonly settings: SystemSettingsService,
    private readonly config: AppConfigService,
  ) {}

  reserveSignIn(email: string, ip: string | undefined): Promise<AuthAttempt> {
    const { maxFailedLogins, lockoutMinutes, maxFailedLoginsPerIp } = this.settings.get("security");
    const account = this.accountKey(email);
    const address = normalizeClientAddress(ip);
    const lockoutMs = lockoutMinutes * MINUTE_MS;
    return this.reserve([
      {
        key: `login:${account}:${address}`,
        limit: maxFailedLogins,
        windowMs: lockoutMs,
        blockMs: lockoutMs,
      },
      { key: `login-ip:${address}`, limit: maxFailedLoginsPerIp, windowMs: HOUR_MS },
      { key: `login-account:${account}`, limit: ACCOUNT_HOURLY_CAP, windowMs: HOUR_MS },
    ]);
  }

  reserveRegistration(ip: string | undefined): Promise<AuthAttempt> {
    const { maxRegistrationsPerIp } = this.settings.get("security");
    return this.reserve([
      {
        key: `register-ip:${normalizeClientAddress(ip)}`,
        limit: maxRegistrationsPerIp,
        windowMs: HOUR_MS,
      },
    ]);
  }

  reservePasswordChange(userId: string): Promise<AuthAttempt> {
    const { maxFailedPasswordChanges, lockoutMinutes } = this.settings.get("security");
    const lockoutMs = lockoutMinutes * MINUTE_MS;
    return this.reserve([
      {
        key: `password:${userId}`,
        limit: maxFailedPasswordChanges,
        windowMs: lockoutMs,
        blockMs: lockoutMs,
      },
      { key: `password-hourly:${userId}`, limit: ACCOUNT_HOURLY_CAP, windowMs: HOUR_MS },
    ]);
  }

  reservePasswordReset(email: string): Promise<AuthAttempt> {
    return this.reserve([
      {
        key: `email-code-reset:${this.accountKey(email)}`,
        limit: EMAIL_CODE_DAILY_CAP,
        windowMs: DAY_MS,
      },
    ]);
  }

  reserveEmailVerification(userId: string): Promise<AuthAttempt> {
    return this.reserve([
      { key: `email-code-verify:${userId}`, limit: EMAIL_CODE_DAILY_CAP, windowMs: DAY_MS },
    ]);
  }

  private accountKey(email: string): string {
    return createHmac("sha256", this.config.deriveKey("rate-limit"))
      .update(email.toLowerCase())
      .digest("hex");
  }

  private async reserve(buckets: RateLimitBucket[]): Promise<AuthAttempt> {
    const decision = await this.store.consume(buckets);
    if (!decision.allowed) {
      throw new AppException(ErrorCode.RATE_LIMITED, {
        detail: "Too many attempts. Try again later.",
        retryAfterSeconds: decision.retryAfterMs / 1000,
      });
    }
    const { ticket } = decision;
    // Only the buckets that block are lockouts; the rest count attempts per window.
    const lockouts = new Set(
      buckets.filter(({ blockMs }) => blockMs !== undefined).map(({ key }) => key),
    );
    return {
      succeed: async () => {
        await Promise.all([...lockouts].map((key) => this.store.clear(key)));
        await this.store.refund({
          ...ticket,
          entries: ticket.entries.filter(({ key }) => !lockouts.has(key)),
        });
      },
      release: () => this.store.refund(ticket),
    };
  }
}
