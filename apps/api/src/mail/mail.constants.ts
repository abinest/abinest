/**
 * Injection token for the mail transport abstraction. Depend on this token +
 * the `MailTransport` interface instead of a concrete class, so the backend
 * (SMTP, SES, Resend, ...) stays swappable.
 *
 * @example
 * constructor(@Inject(MAIL_TRANSPORT) private readonly transport: MailTransport) {}
 */
export const MAIL_TRANSPORT = Symbol("MAIL_TRANSPORT");
