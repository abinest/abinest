import { ErrorCode } from "@abinest/contracts";
import { Inject, Injectable, Logger } from "@nestjs/common";
import mjml2html from "mjml";

import { AppException } from "../common/errors/app.exception";
import { SystemSettingsService } from "../system-settings/system-settings.service";

import { MAIL_TRANSPORT } from "./mail.constants";
import {
  type MailTransport,
  type RenderedMail,
  type SendMailInput,
  type SendTemplateMailInput,
} from "./mail.types";
import { MailTemplateRegistry } from "./templates/template.registry";

/**
 * Facade over template rendering (raw `.mjml` → HTML) and the swappable
 * transport. Prefer `sendTemplate` for product emails; use `send` for fully
 * custom payloads.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(
    @Inject(MAIL_TRANSPORT) private readonly transport: MailTransport,
    private readonly templates: MailTemplateRegistry,
    private readonly settings: SystemSettingsService,
  ) {}

  get enabled(): boolean {
    return this.settings.get("mail").enabled;
  }

  /** Send a pre-rendered message through the configured transport. */
  async send(input: SendMailInput): Promise<void> {
    if (!this.enabled) {
      throw new AppException(ErrorCode.MAIL_DISABLED, {
        detail: "Mail is disabled in the system settings.",
      });
    }
    await this.transport.send(input);
    this.logger.log(`Mail sent to=${normalizeRecipients(input.to)} subject="${input.subject}"`);
  }

  /** Resolve a `.mjml` template, compile to HTML, and send. */
  async sendTemplate(input: SendTemplateMailInput): Promise<void> {
    const rendered = await this.renderTemplate(input.template, {
      appName: this.settings.get("general").appName,
      ...input.vars,
    });

    await this.send({
      to: input.to,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      replyTo: input.replyTo,
      cc: input.cc,
      bcc: input.bcc,
    });
  }

  /** Compile a registered `.mjml` template without sending (useful for tests/preview). */
  async renderTemplate(
    id: SendTemplateMailInput["template"],
    vars: Record<string, string>,
  ): Promise<RenderedMail> {
    const template = this.templates.get(id);
    const { subject, mjml, text } = template.render(vars);
    const { html, errors } = await mjml2html(mjml, { validationLevel: "soft" });

    if (errors.length > 0) {
      this.logger.warn(
        `MJML warnings for template "${id}": ${errors.map((error) => error.formattedMessage).join("; ")}`,
      );
    }

    if (!html) {
      throw new AppException(ErrorCode.MAIL_SEND_FAILED, {
        detail: `MJML compilation produced empty HTML for template "${id}".`,
      });
    }

    return { subject, html, text };
  }
}

function normalizeRecipients(to: string | string[]): string {
  return Array.isArray(to) ? to.join(",") : to;
}
