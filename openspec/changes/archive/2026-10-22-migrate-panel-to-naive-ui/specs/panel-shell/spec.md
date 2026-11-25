# Spec Delta

## Purpose

Defines the panel shell's navigation, light/dark theme and form validation. The look comes from the default theme; it carries no utility classes or hand-written visual classes.

## ADDED Requirements

### Requirement: Signed-in shell exposes navigation and preferences
A signed-in user MUST see the application name, navigation for the routes they may open, a theme control, a locale control, and an account menu that can sign them out. The auth screens MUST show the application name, the theme control, and the locale control to a signed-out visitor.

#### Scenario: Signed-in shell
- **WHEN** a signed-in user opens the app shell
- **THEN** the application name, navigation, theme control, locale control, and account menu are visible

#### Scenario: Auth screen chrome
- **WHEN** a signed-out visitor opens the login or register screen
- **THEN** the application name, theme control, and locale control are visible

### Requirement: Theme follows the saved preference or the system
The panel MUST use light appearance when the saved preference is light and dark appearance when it is dark. When no preference is saved, it MUST follow the system color scheme. Changing the theme control MUST persist the choice in local storage and update the appearance immediately. The light and dark appearances MUST be the component theme defaults, without a custom color palette.

#### Scenario: Saved dark preference
- **WHEN** the saved theme preference is dark and the user opens the panel
- **THEN** the panel renders in the default dark appearance

#### Scenario: System preference when unset
- **WHEN** no theme preference is saved and the system color scheme is light
- **THEN** the panel renders in the default light appearance

#### Scenario: Toggle persists
- **WHEN** the user switches the theme control from light to dark
- **THEN** the panel renders in the default dark appearance and a later visit still uses dark

### Requirement: Navigation collapses below 1024 pixels
When the viewport width is below 1024 pixels, the side navigation MUST stay hidden until the user opens it. Opening it MUST show the same navigation entries in an overlay that the user can dismiss. At 1024 pixels and above, the side navigation MUST stay visible beside the page content without an overlay.

#### Scenario: Narrow viewport hides navigation
- **WHEN** a signed-in user views the shell below 1024 pixels wide
- **THEN** the side navigation is hidden until they open it

#### Scenario: Narrow viewport overlay
- **WHEN** the user opens navigation below 1024 pixels wide and then dismisses it
- **THEN** the navigation entries appear in an overlay and disappear after dismissal

#### Scenario: Wide viewport keeps navigation
- **WHEN** a signed-in user views the shell at 1024 pixels wide or more
- **THEN** the side navigation stays visible beside the content and no overlay is shown

### Requirement: Forms block invalid contract input with a locale message
Login, registration, and admin user edit MUST validate the entered values against the shared request schema before sending the request. Each invalid field MUST show a message in the active locale. The schema's built-in English issue text MUST NOT be shown. A valid submission MUST send the parsed contract values. A blank admin user name MUST be sent as null and MUST be accepted by the form.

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

### Requirement: Request failures show the translated error code
When a panel request fails, the panel MUST show the translated message for the shared error code. It MUST NOT show the raw server detail string.

#### Scenario: Last admin message
- **WHEN** a role update fails with `USER_LAST_ADMIN`
- **THEN** the panel shows the active locale message for that code

### Requirement: Screens do not use a utility stylesheet
The panel MUST lay out and color screens through component props and the default theme. Screen templates MUST NOT depend on a utility-class stylesheet or hand-authored visual classes for spacing, color, or typography. A document-level rule that sets the app root to the viewport height is allowed.

#### Scenario: No utility stylesheet in the panel
- **WHEN** the panel is built
- **THEN** it does not include a utility-class stylesheet and its screen templates do not use hand-authored visual classes for spacing, color, or typography
