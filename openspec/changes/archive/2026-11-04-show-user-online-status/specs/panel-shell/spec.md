# Spec Delta

## MODIFIED Requirements

### Requirement: Signed-in shell exposes navigation and preferences
A signed-in user MUST see the application name and an account trigger. The authenticated shell MUST NOT render a top bar. Opening the account menu MUST show navigation for the routes they may open, a control that changes the caller's stored availability, a theme control, a locale control, a control that opens the profile page, and a control that signs them out. The account trigger MUST show the caller's current raw availability through the shared presence indicator, including `INVISIBLE`. The auth screens MUST show the application name, the theme control, and the locale control to a signed-out visitor on those screens and MUST NOT show an availability picker.

#### Scenario: Signed-in shell
- **WHEN** a signed-in user opens the app shell
- **THEN** the application name and the account trigger are visible and the shell shows no top bar

#### Scenario: Account menu reaches profile
- **WHEN** a signed-in user opens the account menu
- **THEN** the menu includes a control that navigates to the profile page and a control that signs them out

#### Scenario: Preferences sit in the account menu
- **WHEN** a signed-in user opens the account menu
- **THEN** the theme control and the locale control are inside that menu

#### Scenario: Account menu changes availability
- **WHEN** a signed-in user selects `BUSY` in the account menu
- **THEN** the panel sends the status write, the trigger shows Busy, and the menu stays open

#### Scenario: Auth screen chrome
- **WHEN** a signed-out visitor opens the login or register screen
- **THEN** the application name, theme control, and locale control are visible on that screen
