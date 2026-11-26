import { ErrorCode } from "@abinest/contracts";
import { Injectable, Logger, type OnModuleDestroy } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import nodemailer, { type Transporter } from "nodemailer";

import { AppException } from "../../common/errors/app.exception";
import { SystemSettingsService } from "../../system-settings/system-settings.service";
import {
  SYSTEM_SETTINGS_CHANGED_EVENT,
  type SystemSettingsChangedEvent,
} from "../../system-settings/system-settings.types";
import { type MailTransport, type SendMailInput } from "../mail.types";

/**
 * SMTP transport via nodemailer, configured from the `mail` settings group. The transporter
 * is built on first send and dropped when mail settings change, so the next send uses them.
 */
@Injectable()
export class SmtpMailTransport implements MailTransport, OnModuleDestroy {
  private readonly logger = new Logger(SmtpMailTransport.name);
  private transporter?: Transporter;

  constructor(private readonly settings: SystemSettingsService) {}

  @OnEvent(SYSTEM_SETTINGS_CHANGED_EVENT)
  onSettingsChanged(event: SystemSettingsChangedEvent): void {
    if (event.group === "mail") {
      this.reset();
    }
  }

  onModuleDestroy(): void {
    this.reset();
  }

  async send(input: SendMailInput): Promise<void> {
    const { from } = this.settings.get("mail");
    try {
      await this.current().sendMail({
        from,
        to: input.to,
        subject: input.subject,
        html: input.html,
        text: input.text,
        replyTo: input.replyTo,
        cc: input.cc,
        bcc: input.bcc,
      });
    } catch (error) {
      this.logger.error(
        `SMTP send failed: ${error instanceof Error ? error.message : "unknown error"}`,
      );
      throw new AppException(ErrorCode.MAIL_SEND_FAILED, {
        detail: "Failed to send email.",
        cause: error,
      });
    }
  }

  private current(): Transporter {
    if (!this.transporter) {
      const mail = this.settings.get("mail");
      this.transporter = nodemailer.createTransport({
        host: mail.host ?? undefined,
        port: mail.port,
        secure: mail.secure,
        // A user without a readable password still authenticates, so the server reports the
        // failure instead of the message silently going out unauthenticated.
        auth: mail.user.length > 0 ? { user: mail.user, pass: mail.password ?? "" } : undefined,
      });
    }
    return this.transporter;
  }

  private reset(): void {
    this.transporter?.close();
    this.transporter = undefined;
  }
}
