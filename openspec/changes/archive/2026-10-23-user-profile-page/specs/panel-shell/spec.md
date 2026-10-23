# Spec Delta

## MODIFIED Requirements

### Requirement: Signed-in shell exposes navigation and preferences
A signed-in user MUST see the application name, navigation for the routes they may open, a theme control, a locale control, and an account menu that can open the profile page and can sign them out. The auth screens MUST show the application name, the theme control, and the locale control to a signed-out visitor.

#### Scenario: Signed-in shell
- **WHEN** a signed-in user opens the app shell
- **THEN** the application name, navigation, theme control, locale control, and account menu are visible

#### Scenario: Account menu reaches profile
- **WHEN** a signed-in user opens the account menu
- **THEN** the menu includes a control that navigates to the profile page and a control that signs them out

#### Scenario: Auth screen chrome
- **WHEN** a signed-out visitor opens the login or register screen
- **THEN** the application name, theme control, and locale control are visible

### Requirement: Forms block invalid contract input with a locale message
Login, registration, admin user edit, profile name edit, and password change MUST validate the entered values against the shared request schema before sending the request. Each invalid field MUST show a message in the active locale. The schema's built-in English issue text MUST NOT be shown. A valid submission MUST send the parsed contract values. A blank admin user name MUST be sent as null and MUST be accepted by the form. A blank profile name MUST be sent as null and MUST be accepted by the profile form.

#### Scenario: Login rejects an invalid email
- **WHEN** the user submits login with an email the login schema rejects
- **THEN** the email field shows a message in the active locale and no login request is sent

#### Scenario: Registration rejects a short password
- **WHEN** the user submits registration with a password shorter than the register schema allows
- **THEN** the password field shows a message in the active locale and no registration request is sent

#### Scenario: User edit rejects an overlong name
- **WHEN** an admin submits a user name longer than the update schema allows
- **THEN** the name field shows a message in the active locale and no update request is sent

#### Scenario: Blank user name clears the name
- **WHEN** an admin submits the user edit form with an empty name and a valid role
- **THEN** the form sends the name as null and the role as selected

#### Scenario: Profile name rejects an overlong value
- **WHEN** the user submits a profile name longer than the profile update schema allows
- **THEN** the name field shows a message in the active locale and no profile update request is sent

#### Scenario: Blank profile name clears the name
- **WHEN** the user submits the profile name form with an empty name
- **THEN** the form sends the name as null

#### Scenario: Password change rejects a short new password
- **WHEN** the user submits a password change with a new password shorter than the change-password schema allows
- **THEN** the new-password field shows a message in the active locale and no password change request is sent
