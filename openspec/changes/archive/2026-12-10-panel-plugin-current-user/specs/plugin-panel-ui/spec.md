# Spec Delta

## ADDED Requirements

### Requirement: Plugin runtime context exposes the signed-in user
The plugin runtime context MUST offer `me()`. Slot components, embed renderers, room renderers and their descendants read it through the panel SDK, and a composer action's `onActivate` argument carries it. Every call MUST read the panel's current session, not a value captured at load or setup time. The setup context MUST NOT offer `me`.

#### Scenario: Component reads the signed-in user
- **WHEN** Ada is signed in and hello's header component calls `me()`
- **THEN** the result has Ada's `id`

#### Scenario: Composer action reads the signed-in user
- **WHEN** Ada activates a plugin's composer action
- **THEN** `me()` on the `onActivate` argument returns Ada's user

#### Scenario: Another user signs in on the same tab
- **WHEN** Ada signs out and Grace signs in on the same tab without reloading, and a plugin component calls `me()`
- **THEN** the result has Grace's `id`

#### Scenario: Setup has no current user
- **WHEN** a plugin reads `me` on the context passed to `setup`
- **THEN** typechecking the plugin fails

### Requirement: Signed-in user shape
`me()` MUST return `{ id, email, name, avatarUpdatedAt, role }` for the signed-in user. `name` MUST be a string or `null`. `avatarUpdatedAt` MUST be an ISO 8601 string or `null`. `role` MUST be the user's platform role, `USER` or `ADMIN`. The result MUST NOT contain any other field.

#### Scenario: Regular user without an avatar
- **WHEN** user `u1` with email `ada@example.com`, name `Ada`, no avatar and platform role `USER` is signed in and a plugin calls `me()`
- **THEN** the result is `{ id: "u1", email: "ada@example.com", name: "Ada", avatarUpdatedAt: null, role: "USER" }`

#### Scenario: Platform admin
- **WHEN** a platform admin is signed in and a plugin calls `me()`
- **THEN** the result has `role` `ADMIN`

#### Scenario: Self-only fields are not exposed
- **WHEN** the signed-in user's password expires on a known date and a plugin calls `me()`
- **THEN** the result has no `passwordExpiresAt`, `availability` or `emailVerificationPending` field

### Requirement: Current user is reactive and read-only
A Vue computed, watcher or render that calls `me()` MUST run again when the signed-in user or any field of the result changes. Each call MUST return a new object, and changing a returned object MUST NOT change the panel's session or the result of later calls.

#### Scenario: Profile change reaches a plugin component
- **WHEN** a plugin component renders `me()?.name` and the member changes their name in their profile
- **THEN** the component renders the new name without a page reload

#### Scenario: Plugin changes a returned object
- **WHEN** a plugin sets `name` on an object returned by `me()` to `Mallory`
- **THEN** the panel's user menu still shows the member's own name and the next `me()` call returns it

### Requirement: Current user is null after the session ends
`me()` MUST return `null` while the panel has no signed-in user, including after a request returns `401` and before the page moves to the login screen. Plugin components that are still mounted then MUST keep rendering.

#### Scenario: Session expires while a plugin component is open
- **WHEN** a plugin component is open, a request returns `401` and the component calls `me()` before the next navigation
- **THEN** `me()` returns `null` and the room header still renders

### Requirement: Plugin runtime context builds avatar URLs
The plugin runtime context MUST offer `avatarUrl(user, size)`, which takes any `{ id, avatarUpdatedAt }` and `size` `thumb` or `sm`. It MUST return `null` when `avatarUpdatedAt` is `null`. Otherwise it MUST return the same-origin URL that serves that user's avatar at that size to a signed-in member, and the URL MUST change when `avatarUpdatedAt` changes.

#### Scenario: Avatar of the signed-in user
- **WHEN** the signed-in user has an avatar and a plugin calls `avatarUrl(me(), "sm")`
- **THEN** the result is a URL that loads that user's `sm` avatar with the session cookies

#### Scenario: Avatar of a user resolved on the server
- **WHEN** a plugin's server returns a user from `users.get` with a non-null `avatarUpdatedAt`, and the plugin component calls `avatarUrl(user, "thumb")`
- **THEN** the result is a URL that loads that user's `thumb` avatar

#### Scenario: User without an avatar
- **WHEN** a plugin calls `avatarUrl` for a user whose `avatarUpdatedAt` is `null`
- **THEN** the result is `null`

#### Scenario: Replaced avatar gets a new URL
- **WHEN** a user replaces their avatar and a plugin calls `avatarUrl` with the new `avatarUpdatedAt`
- **THEN** the result differs from the URL built with the previous `avatarUpdatedAt`

### Requirement: Panel SDK exports the signed-in user types
`@abinest/plugin-sdk-panel` MUST export types for the signed-in user and for avatar sizes. Its runtime context type MUST declare `me()` as returning that user or `null`.

#### Scenario: Plugin author must handle a missing user
- **WHEN** a plugin reads `me().id` without checking for `null`
- **THEN** typechecking the plugin fails
