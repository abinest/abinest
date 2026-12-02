# account-registration Specification

## Purpose

Decides who can create an account on an instance: the registration mode, the join link a new user may need, the allowed email domains, and how the panel offers sign-up.

## Requirements

### Requirement: Registration follows the registration mode
`POST /auth/register` MUST follow the resolved `access.registration`. With `open` it MUST accept a valid body. With `closed` it MUST reject every request with `403` and `REGISTRATION_CLOSED`, even when a join token is sent. With `invitation` it MUST require an active join token. A rejected request MUST NOT create a user or a session.

#### Scenario: Open by default
- **WHEN** no `access` row is stored and a visitor registers with a new email address
- **THEN** the account is created and a session is issued

#### Scenario: Closed with a join token
- **WHEN** `access.registration` is `closed` and a visitor registers with an active join token
- **THEN** the system responds with `403` and `REGISTRATION_CLOSED` and no user is created

#### Scenario: Closed keeps sign-in
- **WHEN** `access.registration` is `closed` and an existing user signs in
- **THEN** sign-in succeeds

### Requirement: Invitation mode needs an active join token
The register body MUST accept an optional `joinToken` string. With `invitation`, a missing `joinToken` MUST produce `403` and `REGISTRATION_INVITE_REQUIRED`. An unknown token MUST produce `404` and `JOIN_TOKEN_NOT_FOUND`. A revoked or expired token, including one expired by `access.maxJoinLinkDuration`, MUST produce `409` and `JOIN_TOKEN_INACTIVE`. With `open` or `closed`, `joinToken` MUST NOT be checked.

#### Scenario: Invitation without a token
- **WHEN** `access.registration` is `invitation` and a visitor registers without `joinToken`
- **THEN** the system responds with `403` and `REGISTRATION_INVITE_REQUIRED`

#### Scenario: Invitation with an active token
- **WHEN** `access.registration` is `invitation` and a visitor registers with an active join token
- **THEN** the account is created and a session is issued

#### Scenario: Invitation with a revoked token
- **WHEN** `access.registration` is `invitation` and a visitor registers with a revoked join token
- **THEN** the system responds with `409` and `JOIN_TOKEN_INACTIVE` and no user is created

#### Scenario: Open ignores a stale token
- **WHEN** `access.registration` is `open` and a visitor registers with an expired join token
- **THEN** the account is created

### Requirement: Registration does not join the project
Registering with a join token MUST NOT create a membership, MUST NOT consume or change the token, and MUST NOT notify project admins. The token MUST stay usable by other visitors until it is revoked or expires.

#### Scenario: Token stays usable
- **WHEN** a visitor registers with an active join token in `invitation` mode
- **THEN** the new user has no membership and the token is still active for another visitor

### Requirement: Registration checks the email domain
When `access.allowedEmailDomains` is not `null`, registration MUST be rejected with `422` and `EMAIL_DOMAIN_NOT_ALLOWED` unless the text after the last `@` of the email equals a listed domain, ignoring case. A listed domain MUST NOT match its subdomains. The check MUST apply in every registration mode, including with a join token.

#### Scenario: Listed domain
- **WHEN** `access.allowedEmailDomains` is `["acme.com"]` and a visitor registers as `Ali@ACME.com`
- **THEN** the account is created

#### Scenario: Unlisted domain with a join token
- **WHEN** `access.allowedEmailDomains` is `["acme.com"]`, `access.registration` is `invitation`, and a visitor registers as `ali@gmail.com` with an active join token
- **THEN** the system responds with `422` and `EMAIL_DOMAIN_NOT_ALLOWED`

#### Scenario: Subdomain is not covered
- **WHEN** `access.allowedEmailDomains` is `["acme.com"]` and a visitor registers as `ali@mail.acme.com`
- **THEN** the system responds with `422` and `EMAIL_DOMAIN_NOT_ALLOWED`

### Requirement: Registration checks run in a fixed order
Registration MUST check, in order, the registration mode, the join token, the email domain, and whether the email is already in use, and MUST answer with the first failure. A visitor rejected by an earlier check MUST NOT learn whether the email has an account.

#### Scenario: Closed hides an existing account
- **WHEN** `access.registration` is `closed` and a visitor registers with the email of an existing user
- **THEN** the system responds with `403` and `REGISTRATION_CLOSED`, not `AUTH_EMAIL_IN_USE`

#### Scenario: Domain before email in use
- **WHEN** `access.allowedEmailDomains` is `["acme.com"]` and a visitor registers with the email of an existing user at `gmail.com`
- **THEN** the system responds with `422` and `EMAIL_DOMAIN_NOT_ALLOWED`

### Requirement: Access rules affect only new registrations
The registration mode and the domain list MUST NOT affect sign-in, sessions or any other action of existing users. They MUST NOT apply to the admin created from the bootstrap environment variables or to plugin persona users.

#### Scenario: Existing user outside the domain list
- **WHEN** `access.allowedEmailDomains` is `["acme.com"]` and a user registered earlier as `ali@gmail.com` signs in
- **THEN** sign-in succeeds

#### Scenario: Plugin persona
- **WHEN** `access.allowedEmailDomains` is `["acme.com"]` and an admin installs a plugin that has a persona user
- **THEN** the plugin and its persona user are installed

### Requirement: Registration settings apply without a restart
A successful write of the `access` group MUST apply to the next registration request without a restart.

#### Scenario: Registration closed at runtime
- **WHEN** an admin patches `access` with `registration` `closed`
- **THEN** the next registration request is rejected with `REGISTRATION_CLOSED`

### Requirement: The panel offers sign-up only when it can succeed
The sign-in page MUST offer sign-up only when the public `access.registration` is `open`, or when it is `invitation` and the sign-in page was opened from a join screen. The registration page MUST send the token of a `/join/:token` redirect as `joinToken`. Opened without such a redirect, it MUST show a translated explanation and no form when registration is `invitation` or `closed`.

#### Scenario: Closed instance
- **WHEN** `access.registration` is `closed` and a visitor opens the sign-in page
- **THEN** the page offers no sign-up

#### Scenario: Invitation from a join link
- **WHEN** `access.registration` is `invitation` and a visitor chooses sign-up on `/join/:token`
- **THEN** the registration form is shown, the request carries that token, and success returns them to `/join/:token`

#### Scenario: Direct registration address in invitation mode
- **WHEN** `access.registration` is `invitation` and a visitor opens the registration page without a join redirect
- **THEN** the page explains that an invitation link is needed and shows no form

#### Scenario: Rejected domain
- **WHEN** registration fails with `EMAIL_DOMAIN_NOT_ALLOWED`
- **THEN** the form shows the translated message for that code and keeps the input

### Requirement: Registration applies the password policy
`POST /auth/register` MUST check `password` against the password complexity rules of the resolved `security` group after the registration mode, the join token, the email domain and the email-in-use check, and MUST answer a failure with `422` and `PASSWORD_POLICY_VIOLATION`. A visitor rejected by an earlier check MUST NOT learn anything about the password rules. A successful registration MUST set `passwordChangedAt` to now and MUST record the password in `PasswordHistory`. A rejected request MUST NOT create a user or a session. The history rule does not apply, because a new account has no history.

#### Scenario: Weak password
- **WHEN** `passwordRequireUppercase` is on and a visitor registers with `"password1"`
- **THEN** the system responds with `422` and `PASSWORD_POLICY_VIOLATION` listing `uppercase` and no user is created

#### Scenario: Closed registration first
- **WHEN** `access.registration` is `closed` and a visitor registers with a password that breaks a rule
- **THEN** the system responds with `403` and `REGISTRATION_CLOSED`

#### Scenario: First history entry
- **WHEN** a visitor registers with an acceptable password
- **THEN** the account is created with `passwordChangedAt` set to now and one `PasswordHistory` row

### Requirement: The registration form shows the password rules
The registration form MUST show the enabled complexity rules from the public settings with live met and not met marks.

#### Scenario: Rules listed
- **WHEN** `minLength` is `12` and `requireDigit` is on and a visitor opens the registration form
- **THEN** the form lists both rules and marks them not met until the password satisfies them

### Requirement: A new user is verified unless verification is required
When verification is not required, `POST /auth/register` MUST create the user with `emailVerified` `true` and MUST NOT send an email. When verification is required, it MUST create the user with `emailVerified` `false`, issue a session, and send an `EMAIL_VERIFICATION` code to the address, and the response MUST report `emailVerificationPending` `true`. A failure to send the code MUST NOT fail the registration: the user and the session stay, and the user can request a new code.

#### Scenario: Verification not required
- **WHEN** `security.emailVerificationRequired` is `false` and a visitor registers
- **THEN** the user is created with `emailVerified` `true` and no email is sent

#### Scenario: Verification required
- **WHEN** verification is required and a visitor registers
- **THEN** the user is created with `emailVerified` `false`, a session is issued and the address receives a 6-digit code

#### Scenario: Mail disabled
- **WHEN** `security.emailVerificationRequired` is `true`, `mail.enabled` is `false` and a visitor registers
- **THEN** the user is created with `emailVerified` `true`

#### Scenario: SMTP refuses
- **WHEN** verification is required and the SMTP server rejects the code email
- **THEN** the registration succeeds and the user is pending

### Requirement: Registration checks do not change with verification
The order of registration checks MUST stay as defined for registration, and `access.allowedEmailDomains` MUST apply as before. A user rejected by an earlier check MUST NOT receive a code.

#### Scenario: Domain not allowed
- **WHEN** verification is required and a visitor registers with an address outside `access.allowedEmailDomains`
- **THEN** the system responds with `422` and `EMAIL_DOMAIN_NOT_ALLOWED` and no email is sent
