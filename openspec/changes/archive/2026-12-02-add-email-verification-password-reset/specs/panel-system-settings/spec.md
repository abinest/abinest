# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: The Passwords tab edits the password policy`
- TO: `### Requirement: The Authentication tab edits the password policy`

- FROM: `### Requirement: The Passwords tab states what each setting does`
- TO: `### Requirement: The Authentication tab states what each setting does`

## MODIFIED Requirements

### Requirement: Page is organized in tabs
The page MUST show the tabs General, Access, Authentication, Email, Notifications, Files, Plugins, and About. General MUST hold the `general`, `updates`, `calls`, and `diagnostics` groups; Access `access`; Authentication `auth` and `passwordPolicy`; Email `mail`; Notifications `notifications`; Files `files`; Plugins `plugins`. Each group MUST be introduced by a section title and a short explanation. The selected tab MUST be reflected in the URL so that a reload keeps it.

#### Scenario: Reload keeps tab
- **WHEN** an admin selects the Email tab and reloads the page
- **THEN** the Email tab is selected

#### Scenario: Access tab
- **WHEN** an admin selects the Access tab
- **THEN** the tab shows the `access` group with one Save action

#### Scenario: Passwords tab
- **WHEN** an admin selects the Authentication tab
- **THEN** the tab shows the session lifetime, email verification and password policy sections, in that order, and the `auth` and `passwordPolicy` groups each have their own Save action

#### Scenario: Session settings left the General tab
- **WHEN** an admin selects the General tab
- **THEN** it shows no session lifetime or email verification control

### Requirement: The Authentication tab edits the password policy
The Authentication tab MUST edit the minimum length, the four required character classes, how many recent passwords a user cannot reuse, and the days until a password expires. The history control MUST offer an explicit off choice that is selected while the stored value is `0`. The expiry control MUST offer an explicit never expires choice that is selected while the stored value is `null`, and the panel MUST send `{ "expiryDays": null }` when it is chosen. Each option and label MUST have a translated plain-language name.

#### Scenario: Defaults shown
- **WHEN** an admin opens the Authentication tab on a fresh install
- **THEN** a minimum length of 8, no required classes, the last 5 passwords and 90 days are shown, and Save is disabled

#### Scenario: Never expires
- **WHEN** an admin selects never expires and saves
- **THEN** the panel sends `{ "expiryDays": null }`

#### Scenario: History off
- **WHEN** an admin selects history off and saves
- **THEN** the panel sends `{ "historyCount": 0 }`

### Requirement: The Authentication tab states what each setting does
The complexity section MUST say that stricter rules apply only to passwords chosen from now on and do not force a change. The history section MUST say that history is recorded while the check is off, and that a password chosen before this feature existed is not compared until its owner changes it. The expiry section MUST say that users with an expired password can sign in but can only change their password, and that lowering the limit expires affected users at once.

#### Scenario: Expiry explained
- **WHEN** an admin opens the Authentication tab
- **THEN** the expiry section says that users with an expired password can only change their password until they do

#### Scenario: Complexity explained
- **WHEN** an admin opens the Authentication tab
- **THEN** the complexity section says that existing passwords stay valid

## ADDED Requirements

### Requirement: The Authentication tab edits email verification
The email verification section of the Authentication tab MUST offer a switch for `emailVerificationRequired`. The switch MUST be disabled while the stored `mail.enabled` is `false` and MUST say that mail has to be enabled first, unless it is already on. Each text MUST be translated in English and Turkish.

#### Scenario: Mail off
- **WHEN** the stored `mail.enabled` is `false` and `emailVerificationRequired` is `false`
- **THEN** the switch is disabled and says mail has to be enabled first

#### Scenario: Mail on
- **WHEN** the stored `mail.enabled` is `true`
- **THEN** the switch can be changed and saving sends `{ "emailVerificationRequired": true }`

#### Scenario: Stored on while mail is off
- **WHEN** `emailVerificationRequired` is `true` and the stored `mail.enabled` is `false`
- **THEN** the switch is on and the section says verification is not applied until mail is enabled


### Requirement: The Authentication tab states what email verification does
The section MUST say that, while the switch is on, new users must enter an emailed code before using the panel and that unverified existing users are asked for a code at their next request. It MUST say that turning it off or disabling mail lifts the restriction, and that users who never verified stay unverified.

#### Scenario: Effect explained
- **WHEN** an admin opens the Authentication tab
- **THEN** the section explains that existing unverified users are asked for a code when it is on

#### Scenario: Turning off explained
- **WHEN** an admin opens the Authentication tab
- **THEN** the section says that turning verification off lifts the restriction and leaves users unverified
