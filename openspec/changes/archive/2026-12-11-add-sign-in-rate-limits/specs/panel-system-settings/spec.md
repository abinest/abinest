# Spec Delta

## ADDED Requirements

### Requirement: The Security tab edits sign-in protection
The Security tab MUST edit the five sign-in protection fields of `security` in their own section, each with a translated plain-language label. The section MUST show a warning that very low values can lock out real users, including the administrator. It MUST say that the password change limit uses the same block duration as sign-in. Each text MUST be available in English and Turkish.

#### Scenario: Defaults shown
- **WHEN** an admin opens the Security tab on a fresh install
- **THEN** 5 failed sign-ins, 15 minutes, 50 per IP, 5 registrations and 5 password changes are shown, and Save is disabled

#### Scenario: Warning shown
- **WHEN** an admin opens the Security tab
- **THEN** the sign-in protection section shows the lockout warning

#### Scenario: Out of range
- **WHEN** an admin enters `1` failed sign-in and saves
- **THEN** the panel shows the validation message and sends nothing

## MODIFIED Requirements

### Requirement: Page is organized in tabs
The page MUST show the tabs General, Access, Security, Email, Notifications, Files, Plugins, and About. General MUST hold the `general`, `updates`, `calls`, and `diagnostics` groups; Access `access`; Security `security`; Email `mail`; Notifications `notifications`; Files `files`; Plugins `plugins`. Each group MUST be introduced by a section title and a short explanation. The selected tab MUST be reflected in the URL so that a reload keeps it; the Security tab is `?tab=security`.

#### Scenario: Reload keeps tab
- **WHEN** an admin selects the Email tab and reloads the page
- **THEN** the Email tab is selected

#### Scenario: Access tab
- **WHEN** an admin selects the Access tab
- **THEN** the tab shows the `access` group with one Save action

#### Scenario: Passwords tab
- **WHEN** an admin selects the Security tab
- **THEN** the URL has `?tab=security` and the tab shows the session lifetime, email verification, password policy and sign-in protection sections, in that order

#### Scenario: Sections save their own fields
- **WHEN** an admin changes one field in the session section and one in the password policy section and saves
- **THEN** each section sends a patch to `security` with only its own changed field and both changes are stored

#### Scenario: Session settings left the General tab
- **WHEN** an admin selects the General tab
- **THEN** it shows no session lifetime or email verification control
