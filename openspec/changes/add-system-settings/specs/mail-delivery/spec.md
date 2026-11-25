# Spec Delta

## Purpose

Defines how the API sends email using the runtime `mail` settings group. It covers when mail counts as enabled, how SMTP changes take effect, how an admin tests delivery, and when the notification email channel delivers.

## ADDED Requirements

### Requirement: Mail is enabled only by the mail settings group
Mail MUST count as enabled only when the resolved `mail.enabled` is `true`. The mail feature MUST always be loaded, whatever the environment. While mail is disabled, a send attempt MUST fail with `MAIL_DISABLED` and MUST NOT open an SMTP connection.

#### Scenario: Default install
- **WHEN** no `mail` row exists and a product email is sent
- **THEN** the send fails with `MAIL_DISABLED` and no SMTP connection is opened

#### Scenario: Enabled from the panel
- **WHEN** an admin stores `mail` with `enabled` `true` and a valid host, and a product email is sent
- **THEN** the message is delivered through that SMTP host without a restart

### Requirement: SMTP changes apply to the next send
Each send MUST use the SMTP host, port, secure flag, credentials, and sender of the resolved `mail` group at the time of sending. Messages already in progress MAY finish with the previous settings.

#### Scenario: Host changed
- **WHEN** an admin changes `mail.host` from `smtp-a` to `smtp-b` and an email is sent afterwards
- **THEN** that email is sent through `smtp-b`

### Requirement: SMTP authentication follows the stored credentials
The transport MUST authenticate only when `mail.user` is non-empty and the password is readable. When `mail.user` is empty, it MUST connect without authentication. When `mail.user` is set but the password is `unset` or `unreadable`, it MUST authenticate with the user and an empty password.

#### Scenario: Local relay
- **WHEN** `mail.user` is `""` and an email is sent
- **THEN** the SMTP session has no authentication step

#### Scenario: Password lost after key rotation
- **WHEN** `mail.user` is set and the password is `unreadable`
- **THEN** sends are attempted with an empty password and a rejection surfaces as `MAIL_SEND_FAILED`

### Requirement: The application name comes from general settings
Rendered email templates MUST use the resolved `general.appName` as the application name.

#### Scenario: Renamed instance
- **WHEN** `general.appName` is `Acme Chat` and a notification email is rendered
- **THEN** the email shows `Acme Chat` as the application name

### Requirement: Admins can send a test email
`POST /system/settings/mail/test` MUST be available only to `ADMIN` callers. It MUST send one fixed test message through the stored `mail` settings to the caller's own email address, and it MUST NOT accept a recipient in the body. It MUST answer `204` on success, `422` with `MAIL_DISABLED` when mail is disabled, and `502` with `MAIL_SEND_FAILED` when the SMTP server rejects the message. The error detail MUST NOT include the password.

#### Scenario: Successful test
- **WHEN** mail is enabled and reachable and an admin calls the test endpoint
- **THEN** the system responds `204` and the admin's address receives the test message

#### Scenario: SMTP refuses
- **WHEN** the SMTP server rejects authentication
- **THEN** the system responds `502` with `MAIL_SEND_FAILED` and the detail does not contain the password

#### Scenario: Mail disabled
- **WHEN** `mail.enabled` is `false` and an admin calls the test endpoint
- **THEN** the system responds `422` with `MAIL_DISABLED`

#### Scenario: Non-admin
- **WHEN** a signed-in `USER` calls the test endpoint
- **THEN** the system responds `403` with `FORBIDDEN` and no email is sent

### Requirement: The notification email channel follows settings
The notification email channel MUST deliver only when env `NOTIFICATION_ENABLED` is `true`, the resolved `notifications.emailEnabled` is `true`, and the resolved `mail.enabled` is `true`. It MUST evaluate these when each delivery runs. If any of them is false, the email delivery MUST be skipped like any other disabled channel.

#### Scenario: Mail switched off later
- **WHEN** `notifications.emailEnabled` is `true` and an admin then sets `mail.enabled` to `false`
- **THEN** later notifications create no email delivery attempt over SMTP

#### Scenario: Enabled without restart
- **WHEN** notifications are enabled in env and an admin enables mail and then `notifications.emailEnabled`
- **THEN** the next notification is also delivered by email without a restart
