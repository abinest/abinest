# Spec Delta

## ADDED Requirements

### Requirement: Panel creates a join link from the directory

Choosing Invite people in a project row's actions menu MUST open a dialog without changing the route. The dialog MUST offer `unlimited`, `30d`, `7d`, `1d`, and `1h` with `7d` preselected. Submitting MUST create a join token, keep the control busy until it settles, and then show that token's join URL with a copy action. Copy success MUST be confirmed. A failed create MUST show the translated message for that code in the dialog.

#### Scenario: Admin creates a link from the directory

- **WHEN** a project admin chooses Invite people, keeps `7d`, and submits
- **THEN** the dialog shows a join URL that opens `/join/:token` for a token expiring 7 days after creation, and the route stays unchanged

#### Scenario: Admin copies the link

- **WHEN** the admin activates copy on the created join URL
- **THEN** the URL is written to the clipboard and a success message confirms the copy

#### Scenario: Create fails in the dialog

- **WHEN** creating the token fails with `PROJECT_INSUFFICIENT_ROLE`
- **THEN** the dialog shows the translated message for that code and shows no join URL

#### Scenario: Members screen lists the new link

- **WHEN** an admin creates a link from the directory and then opens `/projects/:slug/members`
- **THEN** that token is listed with its join URL and active status
