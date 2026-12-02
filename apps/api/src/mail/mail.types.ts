/** Raw outbound message after template rendering (or written by hand). */
export interface SendMailInput {
  to: string | string[];
  subject: string;
  html: string;
  /** Plain-text fallback for deliverability / clients without HTML. */
  text: string;
  replyTo?: string;
  cc?: string | string[];
  bcc?: string | string[];
}

/** High-level send that resolves a raw `.mjml` template + vars. */
export interface SendTemplateMailInput {
  to: string | string[];
  template: MailTemplateId;
  vars: Record<string, string>;
  replyTo?: string;
  cc?: string | string[];
  bcc?: string | string[];
}

/** Built-in template identifiers. Add new ones alongside their `.mjml` files. */
export type MailTemplateId =
  "notification" | "system-test" | "email-verification" | "password-reset";

export interface RenderedMail {
  subject: string;
  html: string;
  text: string;
}

/**
 * Backend-agnostic mail transport. Implemented today by `SmtpMailTransport`
 * (nodemailer → SMTP / Mailpit). Consumers inject `MAIL_TRANSPORT` typed as
 * this interface — never the concrete class.
 */
export interface MailTransport {
  send(input: SendMailInput): Promise<void>;
}

/** Contract for a mail template backed by a raw `.mjml` file. */
export interface MailTemplate {
  readonly id: MailTemplateId;
  /** Path under `mail/templates/` (e.g. `notification/template.mjml`). */
  readonly file: string;

  /** Build subject + Handlebars-rendered MJML + plain-text from typed/string vars. */
  render(vars: Record<string, string>): {
    subject: string;
    mjml: string;
    text: string;
  };
}
