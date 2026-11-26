# panel-update-banner Specification

## Purpose

Tells platform admins inside the panel shell that a newer stable abinest release is available, links to its release notes, and lets each admin dismiss the notice for one version.

## Requirements

### Requirement: Only admins request the update status
The authenticated app shell MUST request `GET /system/update` only when the signed-in user has the `ADMIN` role. For any other user it MUST NOT send that request or render the banner. Auth and join screens MUST NOT request the status or render the banner.

#### Scenario: Admin opens the shell
- **WHEN** an `ADMIN` opens any page in the authenticated shell
- **THEN** the panel requests `GET /system/update`

#### Scenario: Regular user opens the shell
- **WHEN** a `USER` opens any page in the authenticated shell
- **THEN** the panel does not request `GET /system/update` and shows no banner

### Requirement: The banner shows for an undismissed available update
The shell MUST show the update banner when the status is `available` and `latest` differs from the caller's `system.dismissedUpdateVersion` preference. It MUST NOT show the banner when the status is `current` or `unknown`, when either request fails, while either is loading, or when `latest` equals the dismissed version.

#### Scenario: Update available and not dismissed
- **WHEN** an admin's status is `available` with `latest` `1.4.0` and their dismissed version is `null`
- **THEN** the shell shows the banner

#### Scenario: Same version dismissed
- **WHEN** the status is `available` with `latest` `1.4.0` and the dismissed version is `1.4.0`
- **THEN** the shell shows no banner

#### Scenario: Newer release after a dismissal
- **WHEN** the status is `available` with `latest` `1.4.1` and the dismissed version is `1.4.0`
- **THEN** the shell shows the banner

#### Scenario: Status unknown
- **WHEN** the status is `unknown`
- **THEN** the shell shows no banner and no error

#### Scenario: Status request fails
- **WHEN** `GET /system/update` fails
- **THEN** the shell shows no banner and no error

### Requirement: The banner names both versions and links to the release
The banner MUST state, in the active locale, the latest version and the running version. It MUST offer a link to `releaseUrl` that opens in a new tab without giving the opened page access to the panel window. It MUST NOT offer an action that installs or applies the update.

#### Scenario: Banner content
- **WHEN** the banner shows for `latest` `1.4.0` and `current` `1.3.2`
- **THEN** it shows both versions in the active locale and a release notes link to `releaseUrl` that opens in a new tab

### Requirement: The banner sits above the page content in the shell
The banner MUST render inside the authenticated shell's main area, above the routed page content, on every shell route including room views. It MUST stay in the page flow, MUST NOT cover page content, and MUST NOT appear as a floating message or notification.

#### Scenario: Room view
- **WHEN** the banner shows and the admin opens a room
- **THEN** the banner stays above the room content and the room content remains fully reachable

### Requirement: Dismissing hides the banner for that version
The banner MUST offer a dismiss control. Activating it MUST send `PATCH /preferences` with `system.dismissedUpdateVersion` set to the shown `latest` and MUST follow the panel write feedback rules: busy while in flight, the translated error in the banner on failure, a short-lived acknowledgement on success. On success the banner MUST hide without a page reload.

#### Scenario: Successful dismissal
- **WHEN** an admin dismisses the banner for `1.4.0`
- **THEN** the panel sends `PATCH /preferences` with `{"system.dismissedUpdateVersion": "1.4.0"}`, the banner hides, and a short-lived acknowledgement shows

#### Scenario: Dismissal fails
- **WHEN** the dismissal request fails
- **THEN** the banner stays visible and shows the active-locale error for the failure

#### Scenario: Dismissal follows the admin
- **WHEN** an admin dismissed `1.4.0` in one browser and signs in from another
- **THEN** the other browser shows no banner for `1.4.0`

### Requirement: The panel does not poll for updates
The panel MUST request the update status when the admin shell loads and MUST NOT request it again within one hour in the same tab. It MUST NOT request the status on a timer.

#### Scenario: Navigation within the hour
- **WHEN** an admin navigates between shell pages for 30 minutes after loading the shell
- **THEN** the panel has made one `GET /system/update` request

### Requirement: The Preferences page never renders system keys
The Preferences page MUST NOT render a section, row, or control for any `system.*` key, even when an admin's preferences document contains one.

#### Scenario: Admin opens Preferences
- **WHEN** an `ADMIN` whose document includes `system.dismissedUpdateVersion` opens the Preferences page
- **THEN** the page shows only the appearance and notification sections

### Requirement: Banner presentation follows the panel component language
All banner strings MUST go through i18n with `en` and `tr` entries. The banner MUST use named Naive UI components and MUST NOT add `themeOverrides`. It MUST be readable in the default light and dark themes.

#### Scenario: Turkish locale
- **WHEN** the active locale is `tr` and the banner shows
- **THEN** every banner string is the Turkish entry
