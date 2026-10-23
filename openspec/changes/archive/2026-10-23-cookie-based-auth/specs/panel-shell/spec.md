# Spec Delta

## ADDED Requirements

### Requirement: Signed-in state comes from the cookie session
The panel MUST decide whether a visitor is signed in from the success or failure of `GET /auth/me`. A `401` MUST send the visitor to login when the route requires auth; the panel MUST NOT attempt a token refresh. The account menu sign-out control MUST call logout, MUST clear client session user state, and MUST leave no access token, refresh token, or session id in `localStorage`, `sessionStorage`, or application state.

#### Scenario: Protected route without a session
- **WHEN** a visitor opens a protected route and `/auth/me` returns `401`
- **THEN** the panel redirects to login and does not read an access token from storage

#### Scenario: Sign-out clears the client session
- **WHEN** a signed-in user signs out from the account menu
- **THEN** the panel returns them to the auth screens and application state has no user and no auth token
