# Proposal

## Why

The join link adds members to a project, and the member screen allows role changes, but the only way to remove someone who joined by mistake or who will no longer work on the project is to delete the whole project. An admin must be able to remove a person whose role is `MEMBER`. Removing another admin should not be a separate gate: first change the role to `MEMBER`, then remove.

## What Changes

- A person with the `ADMIN` membership role deletes a membership in the same project whose role is `MEMBER`. The removed person no longer sees that project in the project list and cannot open it by slug.
- A membership with the `ADMIN` role is not deleted by this action. The call returns `409` and `PROJECT_ADMIN_NOT_REMOVABLE`, and the membership stays. Preventing demotion of the last admin (`PROJECT_LAST_ADMIN`) stays the same.
- A `MEMBER` cannot remove anyone. A platform admin cannot remove people in a project they have not joined. A person cannot remove themselves.
- The membership row is deleted. That person's time records, shared entry titles and join tokens in this project stay. No notification is written to the removed person or to the admins.
- Accepting an active join token can make the removed person a `MEMBER` again. Old time records are read again in that person's week once membership returns.
- On the members screen, removal appears only on a row whose role is `MEMBER`. The confirmation, busy control, in-page error and short success confirmation follow the existing panel write rule.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `project-membership`: the sentence forbidding member deletion is narrowed. An admin can delete only a `MEMBER` membership. An `ADMIN` membership is not deleted. Time records and tokens are not removed by this deletion.
- `project-join-link`: the members screen offers removal on rows whose role is `MEMBER`. There is no such action on `ADMIN` rows.

## Impact

- `@abinest/contracts`: the `PROJECT_ADMIN_NOT_REMOVABLE` error code. No request body.
- `apps/api`: `DELETE /projects/:slug/members/:userId`, membership deletion, Bruno request. No schema change; no migration.
- `apps/panel`: row action on `/projects/:slug/members`, `en` / `tr` texts.
- The `weekly-time-entry` week read stays behind the membership filter; this change does not modify that spec. `panel-feedback`, `admin-users` and `runtime-seed` stay the same.
