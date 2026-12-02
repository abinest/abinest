# panel-shell Specification

## Purpose

Defines the panel shell's navigation, light/dark theme and form validation. The appearance comes with the default theme; it carries no utility classes or hand-written visual classes.

## Requirements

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

### Requirement: Signed-in state comes from the cookie session
The panel MUST decide whether a visitor is signed in from the success or failure of `GET /auth/me`. A `401` MUST send the visitor to login when the route requires auth; the panel MUST NOT attempt a token refresh. The account menu sign-out control MUST call logout, MUST clear client session user state, and MUST leave no access token, refresh token, or session id in `localStorage`, `sessionStorage`, or application state.

#### Scenario: Protected route without a session
- **WHEN** a visitor opens a protected route and `/auth/me` returns `401`
- **THEN** the panel redirects to login and does not read an access token from storage

#### Scenario: Sign-out clears the client session
- **WHEN** a signed-in user signs out from the account menu
- **THEN** the panel returns them to the auth screens and application state has no user and no auth token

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

### Requirement: Viewport scale is limited on iOS only
On iOS, the panel MUST add `maximum-scale=1` to the viewport meta tag at startup, before any screen renders, and MUST keep the tag's other values. A device is iOS when its user agent names iPhone, iPad or iPod, or names Macintosh and it reports more than one touch point. On every other device the panel MUST leave the tag unchanged. The panel MUST NOT change font sizes for this.

#### Scenario: iPhone
- **WHEN** the panel starts with an iPhone user agent
- **THEN** the viewport tag keeps its original values and also contains `maximum-scale=1`

#### Scenario: iPad or iPod user agent
- **WHEN** the panel starts with a user agent that names iPad or iPod
- **THEN** the viewport tag contains `maximum-scale=1`

#### Scenario: iPad that identifies as Mac
- **WHEN** the panel starts with a Macintosh user agent on a device that reports more than one touch point
- **THEN** the viewport tag contains `maximum-scale=1`

#### Scenario: Desktop Mac
- **WHEN** the panel starts with a Macintosh user agent on a device that reports at most one touch point
- **THEN** the viewport tag is unchanged

#### Scenario: Android
- **WHEN** the panel starts with an Android user agent on a touch device
- **THEN** the viewport tag is unchanged

#### Scenario: Other desktop
- **WHEN** the panel starts with a Windows or Linux desktop user agent
- **THEN** the viewport tag is unchanged

#### Scenario: Focusing a field on iOS
- **WHEN** a user on iOS focuses a text input or the message editor
- **THEN** the page does not zoom

#### Scenario: Pinch zoom in iOS Safari
- **WHEN** a user pinches to zoom the panel in Safari on iOS
- **THEN** the page zooms

### Requirement: The page behind the panel follows the active theme
The document body MUST use the active component theme's background color on every screen, so areas outside the layouts, including those a mobile browser tints from the page, match the panel. The document root MUST NOT take a background from a component's styles. The document MUST declare the active theme as its color scheme. All three MUST update when the theme changes, without a reload.

#### Scenario: Dark theme
- **WHEN** the panel renders in the dark appearance
- **THEN** the body uses the default dark theme background, the document root has no background of its own, and the document color scheme is dark

#### Scenario: Light theme
- **WHEN** the panel renders in the light appearance
- **THEN** the body uses the default light theme background and the document color scheme is light

#### Scenario: Theme change
- **WHEN** a user switches the theme while the panel is open
- **THEN** the body background and the document color scheme change to the new theme without a reload

#### Scenario: Presence dot on screen
- **WHEN** a screen that shows a presence dot renders in the dark appearance
- **THEN** the dot's color applies to the dot only and to no other element

### Requirement: Document theme variables mirror the active component theme
The document root MUST carry one CSS variable for each common token of the active component theme, named in kebab case (`primaryColor` as `--primary-color`, `textColor1` as `--text-color-1`), whose value equals that token. The panel MUST take these values from the component theme, not from hand-written copies. They MUST be present before the first screen renders and MUST update when the theme changes, without a reload.

#### Scenario: Light theme variables
- **WHEN** the panel renders in the light appearance
- **THEN** `--primary-color`, `--divider-color`, `--text-color-1`, `--card-color` and `--base-color` on the document root equal the default light theme's values

#### Scenario: Dark theme variables
- **WHEN** the panel renders in the dark appearance
- **THEN** `--primary-color`, `--divider-color`, `--text-color-1`, `--card-color` and `--base-color` on the document root equal the default dark theme's values

#### Scenario: Theme change updates the variables
- **WHEN** a user switches the theme while the panel is open
- **THEN** every theme variable on the document root takes the new theme's value without a reload

#### Scenario: Content outside the app root
- **WHEN** a popover, dropdown or modal renders outside the app root element
- **THEN** its styles resolve the same theme variables as content inside the app root

### Requirement: Panel styles take theme colors from document theme variables
Panel styles MUST take theme colors, radii and shadows only from the document theme variables. They MUST NOT read component-private variables of the component library, MUST NOT fall back to fixed colors, and MUST NOT mix fixed colors into theme colors. Neutral borders, fills and muted text MUST NOT be derived from the inherited text color, except where the fill tints a status tone carried by its own element. Text on a primary or error filled surface MUST use the theme's base color.

#### Scenario: No component-private variables
- **WHEN** the panel is built
- **THEN** no panel style reads a component-private `--n-*` variable and no style uses a `--primary-color-text` variable

#### Scenario: Presence dot ring follows the theme
- **WHEN** a presence dot renders in the dark appearance
- **THEN** its ring uses a dark theme surface color and no white fallback

#### Scenario: Dividers outside a card
- **WHEN** the room header or the call view renders
- **THEN** their dividers are drawn in the theme divider color

#### Scenario: Unread badge in dark mode
- **WHEN** the directory shows an unread count in the dark appearance
- **THEN** the badge uses a theme primary color and its text uses the theme base color

#### Scenario: Mention badge follows the theme
- **WHEN** the mention inbox shows a count in the dark appearance
- **THEN** the badge uses the dark theme error color and its text uses the theme base color

#### Scenario: Message field and code block lines
- **WHEN** the message field or a code block renders
- **THEN** its outline is the theme border color and its inner separators are the theme divider color

#### Scenario: Call record tint keeps its tone
- **WHEN** a call record with a status tone renders
- **THEN** its icon background is a tint of that tone

#### Scenario: Colors that do not follow the theme
- **WHEN** a code block's syntax highlighting or the dark overlay on an image attachment renders
- **THEN** it keeps its own fixed palette in both appearances
