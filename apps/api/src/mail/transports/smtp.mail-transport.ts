import { ErrorCode } from "@abinest/contracts";
import { Injectable, Logger } from "@nestjs/common";
import nodemailer, { type Transporter } from "nodemailer";

import { AppException } from "../../common/errors/app.exception";
import { AppConfigService, type MailConfig } from "../../config/app-config.service";
import { type MailTransport, type SendMailInput } from "../mail.types";

/**
 * SMTP transport via nodemailer. Works against Mailpit in development and any
 * real SMTP relay in staging/prod. Auth is omitted when credentials are empty.
 */
@Injectable()
export class SmtpMailTransport implements MailTransport {
  private readonly logger = new Logger(SmtpMailTransport.name);
  private readonly config: MailConfig;
  private readonly transporter: Transporter;

  constructor(appConfig: AppConfigService) {
    this.config = appConfig.mail;
    this.transporter = nodemailer.createTransport({
      host: this.config.host,
      port: this.config.port,
      secure: this.config.secure,
      auth:
        this.config.user.length > 0
          ? { user: this.config.user, pass: this.config.password }
          : undefined,
    });
  }

  async send(input: SendMailInput): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: this.config.from,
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
}
