# Spec Delta

## ADDED Requirements

### Requirement: The General tab edits email verification
The `auth` section of the General tab MUST offer a switch for `emailVerificationRequired`. The switch MUST be disabled while the stored `mail.enabled` is `false` and MUST say that mail has to be enabled first, unless it is already on. Each text MUST be translated in English and Turkish.

#### Scenario: Mail off
- **WHEN** the stored `mail.enabled` is `false` and `emailVerificationRequired` is `false`
- **THEN** the switch is disabled and says mail has to be enabled first

#### Scenario: Mail on
- **WHEN** the stored `mail.enabled` is `true`
- **THEN** the switch can be changed and saving sends `{ "emailVerificationRequired": true }`

#### Scenario: Stored on while mail is off
- **WHEN** `emailVerificationRequired` is `true` and the stored `mail.enabled` is `false`
- **THEN** the switch is on and the section says verification is not applied until mail is enabled


### Requirement: The General tab states what email verification does
The section MUST say that, while the switch is on, new users must enter an emailed code before using the panel and that unverified existing users are asked for a code at their next request. It MUST say that turning it off or disabling mail lifts the restriction, and that users who never verified stay unverified.

#### Scenario: Effect explained
- **WHEN** an admin opens the General tab
- **THEN** the section explains that existing unverified users are asked for a code when it is on

#### Scenario: Turning off explained
- **WHEN** an admin opens the General tab
- **THEN** the section says that turning verification off lifts the restriction and leaves users unverified
