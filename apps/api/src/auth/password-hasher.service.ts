import { ErrorCode } from "@abinest/contracts";
import { Injectable } from "@nestjs/common";
import * as argon2 from "argon2";

import { AppException } from "../common/errors/app.exception";

// Each operation takes 64 MiB, inside a 512M container that also runs the plugin workers.
const MAX_RUNNING = 2;
const MAX_WAITING = 20;
const MAX_WAIT_MS = 5_000;
const RETRY_AFTER_SECONDS = 5;

/** The only way request handling may run argon2, so that the cap holds. */
@Injectable()
export class PasswordHasher {
  private running = 0;
  private readonly waiting: (() => void)[] = [];

  hash(password: string): Promise<string> {
    return this.inSlot(() => argon2.hash(password));
  }

  verify(passwordHash: string, password: string): Promise<boolean> {
    return this.inSlot(() => argon2.verify(passwordHash, password));
  }

  private async inSlot<T>(operation: () => Promise<T>): Promise<T> {
    await this.acquire();
    try {
      return await operation();
    } finally {
      this.release();
    }
  }

  private acquire(): Promise<void> {
    if (this.running < MAX_RUNNING) {
      this.running += 1;
      return Promise.resolve();
    }
    if (this.waiting.length >= MAX_WAITING) {
      return Promise.reject(busy());
    }
    return new Promise((resolve, reject) => {
      const grant = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        this.waiting.splice(this.waiting.indexOf(grant), 1);
        reject(busy());
      }, MAX_WAIT_MS);
      this.waiting.push(grant);
    });
  }

  private release(): void {
    const next = this.waiting.shift();
    if (next) {
      next();
    } else {
      this.running -= 1;
    }
  }
}

function busy(): AppException {
  return new AppException(ErrorCode.RATE_LIMITED, {
    detail: "The server is busy. Try again shortly.",
    retryAfterSeconds: RETRY_AFTER_SECONDS,
  });
}
