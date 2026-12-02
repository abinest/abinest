# Spec Delta

## ADDED Requirements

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
