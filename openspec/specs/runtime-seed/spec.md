# runtime-seed Specification

## Purpose

API açılışında sıralı runtime seed adımlarını çalıştırır ve kullanıcı tablosu boşsa yapılandırılmış sistem adminini oluşturur.

## Requirements

### Requirement: Startup runs seed steps in order
The system MUST run registered runtime seed steps during process startup, before it accepts traffic, in a single defined order. A step that writes nothing MUST NOT prevent later steps from running.

#### Scenario: Ordered execution
- **WHEN** startup has two registered seed steps and the first step writes nothing
- **THEN** the second step still runs

### Requirement: Bootstrap system admin on an empty user table
When the user table contains no rows at startup, the system MUST create exactly one user with the platform admin role, using `ADMIN_EMAIL` and `ADMIN_PASSWORD`. The stored email MUST be the configured address in lowercase. The stored password MUST be an argon2 hash, and the plaintext password MUST NOT be written to logs.

#### Scenario: Empty database creates an admin
- **WHEN** startup runs and the user table is empty and both admin environment variables are valid
- **THEN** the system creates one admin user for that email and startup continues

#### Scenario: Existing users skip admin creation
- **WHEN** startup runs and the user table already contains at least one row
- **THEN** the system does not insert a user and does not change existing rows

#### Scenario: Admin can sign in
- **WHEN** the bootstrap admin was created and a client logs in with the configured email and password
- **THEN** authentication succeeds and the session role is the platform admin role

### Requirement: Missing or invalid admin credentials fail a bootstrap that needs them
If the user table is empty, startup MUST fail without creating a user when `ADMIN_EMAIL` or `ADMIN_PASSWORD` is missing. If either variable is set, both MUST be present and valid regardless of how many users exist: the email MUST be a valid email address and the password MUST be between 8 and 128 characters. Invalid or partial configuration MUST fail startup before the process accepts traffic.

#### Scenario: Empty database without credentials
- **WHEN** startup runs, the user table is empty, and either admin environment variable is missing
- **THEN** startup fails and no user is created

#### Scenario: Populated database without credentials
- **WHEN** startup runs, the user table already contains a user, and both admin environment variables are unset
- **THEN** startup continues and no user is created

#### Scenario: Partial or invalid credentials
- **WHEN** startup runs and only one admin environment variable is set, or the email is not a valid email, or the password is outside 8 to 128 characters
- **THEN** startup fails before the process accepts traffic

### Requirement: Concurrent bootstrap collapses to one admin
When two processes start against the same empty database with the same admin email, the system MUST end with a single user for that email and both processes MUST finish startup successfully.

#### Scenario: Duplicate email on concurrent create
- **WHEN** two processes both observe an empty user table and both attempt to create the configured admin email
- **THEN** exactly one user with that email exists and neither process fails startup because of the duplicate
