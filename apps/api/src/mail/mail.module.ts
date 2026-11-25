import { Global, Module } from "@nestjs/common";

import { MAIL_TRANSPORT } from "./mail.constants";
import { MailService } from "./mail.service";
import { MailTemplateRegistry } from "./templates/template.registry";
import { SmtpMailTransport } from "./transports/smtp.mail-transport";

/**
 * Exposes mail sending app-wide. Transport is bound behind `MAIL_TRANSPORT`
 * so SMTP can be swapped for SES/Resend later without touching consumers.
 * Templates are raw `.mjml` files compiled via `mjml2html` at send time.
 */
@Global()
@Module({
  providers: [
    MailService,
    MailTemplateRegistry,
    { provide: MAIL_TRANSPORT, useClass: SmtpMailTransport },
  ],
  exports: [MailService],
})
export class MailModule {}
