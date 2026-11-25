# Spec Delta

## MODIFIED Requirements

### Requirement: Signed-in shell exposes navigation and preferences
A signed-in user MUST see the application name and an account trigger. The authenticated shell MUST NOT render a top bar. Opening the account menu MUST show navigation for the routes they may open, a theme control, a locale control, a control that opens the profile page, and a control that signs them out. The auth screens MUST show the application name, the theme control, and the locale control to a signed-out visitor on those screens.

#### Scenario: Signed-in shell
- **WHEN** a signed-in user opens the app shell
- **THEN** the application name and the account trigger are visible and the shell shows no top bar

#### Scenario: Account menu reaches profile
- **WHEN** a signed-in user opens the account menu
- **THEN** the menu includes a control that navigates to the profile page and a control that signs them out

#### Scenario: Preferences sit in the account menu
- **WHEN** a signed-in user opens the account menu
- **THEN** the theme control and the locale control are inside that menu

#### Scenario: Auth screen chrome
- **WHEN** a signed-out visitor opens the login or register screen
- **THEN** the application name, theme control, and locale control are visible on that screen

### Requirement: Navigation collapses below 1024 pixels
When the viewport width is below 1024 pixels, the side navigation MUST stay hidden until the user opens it from a control at the leading edge of the content frame. That control MUST be the only shell control in the content frame. Opening it MUST show the same navigation entries in an overlay that the user can dismiss. At 1024 pixels and above, the side navigation MUST stay visible beside the page content without an overlay, and that content-frame control MUST be absent.

#### Scenario: Narrow viewport hides navigation
- **WHEN** a signed-in user views the shell below 1024 pixels wide
- **THEN** the side navigation is hidden until they open it

#### Scenario: Narrow viewport overlay
- **WHEN** the user opens navigation below 1024 pixels wide and then dismisses it
- **THEN** the navigation entries appear in an overlay and disappear after dismissal

#### Scenario: Narrow viewport opens from the content frame
- **WHEN** a signed-in user below 1024 pixels wide uses the control at the leading edge of the content frame
- **THEN** the side navigation opens and the content frame shows no other shell control

#### Scenario: Wide viewport keeps navigation
- **WHEN** a signed-in user views the shell at 1024 pixels wide or more
- **THEN** the side navigation stays visible beside the content, no overlay is shown, and the content frame has no directory control
