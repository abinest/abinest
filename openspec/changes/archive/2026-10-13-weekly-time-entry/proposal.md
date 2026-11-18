# Proposal

## Why

A member cannot record how much time they spend on which work item during a week within a project. Neither the schema nor the panel has a counterpart for this. Project membership exists, so recording can now sit on top of that membership.

## What Changes

- On the `/time` screen, the member sees the grid for the selected week. A row is the name of a work item, belonging to that member and that week. Columns are Sunday–Saturday. A cell is the time for that day. An empty cell is not a record. The week is the Sunday the Naive week picker selects; the query does not have to be a Monday.
- The week is saved in one request. The save makes the caller's rows for that week match the submitted ones. A row of the caller's that is missing from the body is deleted. Another member's row is not changed by this request.
- While the draft differs from the week on the server, the page shows an unsaved-changes warning. Changing the week or leaving the screen asks for confirmation if it would discard the draft. If the user cancels, the draft stays.
- A member sees and edits only their own grid. A person whose project membership role is `ADMIN` can see, read-only, the grids of other members who have rows in that week. They cannot change another person's rows. A non-member gets `404`. Platform role does not open this screen without membership.
- Counter, invitations, member list, channels and cards are outside this change. A work item name is not a separate record carried across weeks.

## Capabilities

### New Capabilities

- `weekly-time-entry`: a member writes Sunday–Saturday durations to work rows in a project week, saves the week in one request, is warned about an unsaved draft, and a project admin sees other members' rows read-only.

### Modified Capabilities

- None. `project-membership` defines project creation and membership roles; this record uses that role and does not change the project requirements. `admin-users` and `runtime-seed` do not cover this behavior.

## Impact

- `@abinest/contracts`: weekly grid schema and the save body. Duration and week errors use the existing `VALIDATION_FAILED` code; the membership gate uses the existing `PROJECT_NOT_FOUND` code.
- `apps/api`: time row and day cell, read with a membership check, and a write that replaces the caller's week; Bruno collection.
- `apps/panel`: `/projects/:slug/time`, the week picker, the grid, a single save, the unsaved-changes warning and leave confirmation, `en` / `tr` texts. Write feedback follows the existing panel rule: the button shows loading, errors stay in the page flow, and success is a single confirmation message.
- Invitations, member management, channels and chat do not change.
