# Spec Delta

## ADDED Requirements

### Requirement: BOT accounts cannot authenticate
A `User` whose role is `BOT` MUST NOT receive a session. Login with that user's email MUST respond `401` and `AUTH_INVALID_CREDENTIALS` whether or not the password matches, the same as an unknown email. Presenting a `sid` cookie whose session user is `BOT` MUST fail like an invalid session and MUST NOT slide idle expiry. Registration MUST keep creating `USER` accounts and MUST NOT create `BOT`.

#### Scenario: Bot email cannot log in
- **WHEN** a caller posts login with email `hello@bot.example.com` for the hello persona
- **THEN** the response is `401` and `AUTH_INVALID_CREDENTIALS` and no `Session` row is created

#### Scenario: Bot session cookie is rejected
- **WHEN** a request presents a `sid` whose user role is `BOT`
- **THEN** the response is `401` and the handler does not run as that user

#### Scenario: Register stays human
- **WHEN** a caller registers a new account
- **THEN** the created user role is `USER`
