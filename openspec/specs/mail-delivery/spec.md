# mail-delivery Specification

## Purpose

Defines how the API sends email using the runtime `mail` settings group. It covers when mail counts as enabled, how SMTP changes take effect, and how an admin tests delivery.

## Requirements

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

### Requirement: Code emails use fixed English templates
The email verification code and the password reset code MUST each have a registered template, rendered in English with the resolved `general.appName`. Each email MUST show the 6-digit code, say that it is valid for 15 minutes, and say that the recipient can ignore the message when they did not ask for it. Neither email MUST contain a link, the user's password or any other secret.

#### Scenario: Verification email
- **WHEN** a verification code is issued to `ali@acme.com` on an instance named `Acme Chat`
- **THEN** the message goes to `ali@acme.com`, names `Acme Chat`, shows the code and says it is valid for 15 minutes

#### Scenario: Reset email
- **WHEN** a reset code is issued
- **THEN** the message shows the code, says it is valid for 15 minutes and contains no link

### Requirement: Code emails send only while mail is enabled
A code MUST NOT be issued while `mail.enabled` is `false`. Sending a code email MUST use the same transport and error behaviour as every other product email.

#### Scenario: Mail disabled
- **WHEN** a code email is attempted while `mail.enabled` is `false`
- **THEN** no code is stored and the send fails with `MAIL_DISABLED`
