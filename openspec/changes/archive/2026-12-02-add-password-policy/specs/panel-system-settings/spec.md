## MODIFIED Requirements

### Requirement: Page is organized in tabs
The page MUST show the tabs General, Access, Passwords, Email, Notifications, Files, Plugins, and About. General MUST hold the `general`, `auth`, `updates`, `calls`, and `diagnostics` groups; Access `access`; Passwords `passwordPolicy`; Email `mail`; Notifications `notifications`; Files `files`; Plugins `plugins`. Each group MUST be introduced by a section title and a short explanation. The selected tab MUST be reflected in the URL so that a reload keeps it.

#### Scenario: Reload keeps tab
- **WHEN** an admin selects the Email tab and reloads the page
- **THEN** the Email tab is selected

#### Scenario: Access tab
- **WHEN** an admin selects the Access tab
- **THEN** the tab shows the `access` group with one Save action

#### Scenario: Passwords tab
- **WHEN** an admin selects the Passwords tab
- **THEN** the tab shows the `passwordPolicy` group with one Save action

## ADDED Requirements

### Requirement: The Passwords tab edits the password policy
The Passwords tab MUST edit the minimum length, the four required character classes, how many recent passwords a user cannot reuse, and the days until a password expires. The history control MUST offer an explicit off choice that is selected while the stored value is `0`. The expiry control MUST offer an explicit never expires choice that is selected while the stored value is `null`, and the panel MUST send `{ "expiryDays": null }` when it is chosen. Each option and label MUST have a translated plain-language name.

#### Scenario: Defaults shown
- **WHEN** an admin opens the Passwords tab on a fresh install
- **THEN** a minimum length of 8, no required classes, the last 5 passwords and 90 days are shown, and Save is disabled

#### Scenario: Never expires
- **WHEN** an admin selects never expires and saves
- **THEN** the panel sends `{ "expiryDays": null }`

#### Scenario: History off
- **WHEN** an admin selects history off and saves
- **THEN** the panel sends `{ "historyCount": 0 }`

### Requirement: The Passwords tab states what each setting does
The complexity section MUST say that stricter rules apply only to passwords chosen from now on and do not force a change. The history section MUST say that history is recorded while the check is off, and that a password chosen before this feature existed is not compared until its owner changes it. The expiry section MUST say that users with an expired password can sign in but can only change their password, and that lowering the limit expires affected users at once.

#### Scenario: Expiry explained
- **WHEN** an admin opens the Passwords tab
- **THEN** the expiry section says that users with an expired password can only change their password until they do

#### Scenario: Complexity explained
- **WHEN** an admin opens the Passwords tab
- **THEN** the complexity section says that existing passwords stay valid
