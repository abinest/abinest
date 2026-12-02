import { ErrorCode } from "@abinest/contracts";
import { Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { AppConfigService } from "../config/app-config.service";
import { type EmailCodePurpose, Prisma } from "../generated/prisma/client";
import { MailService } from "../mail/mail.service";
import { type MailTemplateId } from "../mail/mail.types";
import { PrismaService } from "../prisma/prisma.service";

import {
  EMAIL_CODE_MAX_ATTEMPTS,
  EMAIL_CODE_RESEND_INTERVAL_MS,
  EMAIL_CODE_TTL_MS,
  emailCodeHashesMatch,
  generateEmailCode,
  hashEmailCode,
} from "./email-code";

const TEMPLATE_BY_PURPOSE: Record<EmailCodePurpose, MailTemplateId> = {
  EMAIL_VERIFICATION: "email-verification",
  PASSWORD_RESET: "password-reset",
};

type EmailCodeClient = Pick<Prisma.TransactionClient, "emailCode">;

/**
 * Issues and checks the short emailed codes. All limits (expiry, attempts, resend interval,
 * single use) are enforced by conditional writes, so they hold under parallel requests and
 * across API instances.
 */
@Injectable()
export class EmailCodeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly mail: MailService,
  ) {}

  /**
   * Stores a fresh code for the user and emails it. Returns false, sending nothing, for an
   * unknown user or a BOT. Throws `MAIL_DISABLED` before storing anything while mail is off,
   * and `RATE_LIMITED` while the previous code is younger than the resend interval.
   */
  async issue(userId: string, purpose: EmailCodePurpose): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, role: true },
    });
    if (!user || user.role === "BOT") {
      return false;
    }
    if (!this.mail.enabled) {
      throw new AppException(ErrorCode.MAIL_DISABLED, {
        detail: "Mail is disabled in the system settings.",
      });
    }

    const code = generateEmailCode();
    await this.store(userId, purpose, code);
    await this.mail.sendTemplate({
      to: user.email,
      template: TEMPLATE_BY_PURPOSE[purpose],
      vars: { code },
    });
    return true;
  }

  /** Counts one attempt and reports whether the code is correct. Does not use the code up. */
  async check(userId: string, purpose: EmailCodePurpose, code: string): Promise<boolean> {
    let row: { codeHash: string };
    try {
      // The conditions and the increment are one statement, so parallel guesses cannot exceed the limit.
      row = await this.prisma.emailCode.update({
        where: {
          userId_purpose: { userId, purpose },
          usedAt: null,
          expiresAt: { gt: new Date() },
          attempts: { lt: EMAIL_CODE_MAX_ATTEMPTS },
        },
        data: { attempts: { increment: 1 } },
        select: { codeHash: true },
      });
    } catch (error) {
      if (isPrismaError(error, "P2025")) {
        return false;
      }
      throw error;
    }
    return emailCodeHashesMatch(row.codeHash, this.hash(userId, purpose, code));
  }

  /**
   * Marks the code used. Bound to the code's hash, so a code issued after `check` is not used up.
   * Pass a transaction client to commit it together with the change the code authorises.
   */
  async consume(
    userId: string,
    purpose: EmailCodePurpose,
    code: string,
    client: EmailCodeClient = this.prisma,
  ): Promise<boolean> {
    const { count } = await client.emailCode.updateMany({
      where: { userId, purpose, usedAt: null, codeHash: this.hash(userId, purpose, code) },
      data: { usedAt: new Date() },
    });
    return count === 1;
  }

  async verify(userId: string, purpose: EmailCodePurpose, code: string): Promise<boolean> {
    return (await this.check(userId, purpose, code)) && (await this.consume(userId, purpose, code));
  }

  private async store(userId: string, purpose: EmailCodePurpose, code: string): Promise<void> {
    const now = Date.now();
    const fields = {
      codeHash: this.hash(userId, purpose, code),
      expiresAt: new Date(now + EMAIL_CODE_TTL_MS),
      attempts: 0,
      usedAt: null,
      issuedAt: new Date(now),
    };

    const replaced = await this.prisma.emailCode.updateMany({
      where: { userId, purpose, issuedAt: { lte: new Date(now - EMAIL_CODE_RESEND_INTERVAL_MS) } },
      data: fields,
    });
    if (replaced.count > 0) {
      return;
    }

    try {
      await this.prisma.emailCode.create({ data: { userId, purpose, ...fields } });
    } catch (error) {
      if (isPrismaError(error, "P2002")) {
        throw new AppException(ErrorCode.RATE_LIMITED, {
          detail: "A code was sent a moment ago. Try again shortly.",
        });
      }
      throw error;
    }
  }

  private hash(userId: string, purpose: EmailCodePurpose, code: string): string {
    return hashEmailCode(this.config.jwtAccessSecret, userId, purpose, code);
  }
}

function isPrismaError(error: unknown, code: string): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}
