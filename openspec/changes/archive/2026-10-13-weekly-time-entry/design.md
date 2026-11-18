# Design

## Context

`Project` and `Membership` exist. Project endpoints read the membership by slug; if there is no row, it returns `PROJECT_NOT_FOUND` (`404`). The platform `@Roles` does not interfere with this gate. The global JWT guard returns `401` for unauthenticated requests. Contracts use Zod and `.strict()` bodies. The panel uses Naive UI, TanStack Query and `errors.<ErrorCode>` i18n. A successful write uses `useMessage().success`; errors stay in the page flow as `NText`. Calendar math is done with dayjs. See proposal.md and `specs/weekly-time-entry/spec.md`.

## Goals / Non-Goals

**Goals:**

- The week is replaced in a single transaction, for the caller's rows only.
- The calendar day does not shift because of the time zone.
- A member's response does not carry another member's rows or email.

**Non-Goals:**

- New error codes, member list, counter.
- Saving merging someone else's rows or returning a version conflict.

## Decisions

### Schema

Two tables. The work item lives in the project's shared pool. The duration is kept separately as user + item + calendar day. The week is not a column; the day in the query selects the Sunday–Saturday range that contains it. A day with no duration writes no row. An item whose duration is deleted stays in the pool.

`TimesheetEntry`: `id` cuid, `projectId`, `title`, `description` nullable, `createdAt`, `updatedAt`. `@@unique([projectId, title])`. Table `timesheet_entries`. `onDelete: Cascade` when the project is deleted. The same title is stored once per project, case-sensitive after trimming. A new title creates an item; an existing title is selected.

`Timesheet`: `id` cuid, `userId`, `timesheetEntryId`, `projectId`, `date` `@db.Date`, `seconds`, `createdAt`, `updatedAt`. `@@unique([userId, timesheetEntryId, date])`, `@@index([projectId, date])`. Table `timesheets`. `onDelete: Cascade` when the user, the item or the project is deleted. The `projectId` is the same as the item's project.

`date` is a calendar day. It is written as `YYYY-MM-DD` at UTC noon and read back using the UTC date parts. A week is seven days, Sunday–Saturday. There is no day enum. Date shifts are done with dayjs `startOf("week")`; the week is not pinned to Monday.

Alternative: a parent table tying the title to the week. Empty rows would be stored, and the item would be closed to one user and one week; the shared pool could not be selected.

### Authorization and replacement

`GET` and `PUT /timesheet?week=YYYY-MM-DD`. Item search is `GET /timesheet/projects/:slug/entries`. A single controller, `TimesheetController`. No `@Roles`. The week read does not ask for a project: the caller gets their own durations in every project they are a member of. A caller with no memberships gets an empty week and not a `404`. Each row carries the project slug. If the slug is missing or the caller is not a member of that project, it returns `PROJECT_NOT_FOUND` and nothing is written.

The `PUT` body contains only the caller's rows. The transaction locks the caller's membership rows with `FOR UPDATE`, then deletes that user's durations for the Sunday–Saturday of that week in the projects they belong to. Each title is `upsert`-ed as a `TimesheetEntry` in its own project; the description stays if it is not in the body, and is written if it is. Days with minutes become `Timesheet` rows. Another user's durations and the pool items are not touched. The lock prevents two saves from interleaving so that both bodies remain; if two tabs save one after another, the last one to finish stays.

The read returns the caller's durations grouped by project name, then by title. Durations are on the row keyed `YYYY-MM-DD`, in seconds. Each row carries the project's `slug` and `name`. The item pool is not in this response; `GET /timesheet/projects/:slug/entries` returns the initial list, or a search with a `q` of at least three characters. Other members' durations are not part of this view.

### Contract

`packages/contracts/src/timesheet/`. Response:

- `week`: `YYYY-MM-DD` Sunday
- `rows[]`: `id`, `title`, `description` (`string | null`), `project` (`slug`, `name`), optional `YYYY-MM-DD` keys (seconds)

The save body is `.strict()`: in `rows[]`, `project` (slug), `title` (trimmed, 1–120), optional `description` (trimmed, at most 500, `null` if empty), and seconds for the days of that week. A user id, a day name, or a date outside the week returns `422` / `VALIDATION_FAILED`. Seconds must be positive, a multiple of 900, and at most 86400. A title repeated in the same project after trimming returns `422`. The same title in different projects is valid. If the week query is not a real `YYYY-MM-DD`, it returns `422`. The query may be any day of the week; the response is the Sunday of that week. The database stores seconds. The panel shows the cell as hours and sends seconds on save.

No new `ErrorCode`.

On `PUT` success, it returns the view that the same caller's read would return.

### Panel

Route `/time`, name `time`, `requiresAuth` in the shell. The side menu has a time item for every signed-in user. The grid is not filtered by project. The project is chosen in the add-row field, and it is labeled. `projects/:slug/time` redirects to this address; the slug only pre-fills the add field. Choosing a project does not create a draft.

The week is stored in the route query as `week`. If there is no query, the Sunday of the viewer's local calendar is `replace`d in. The previous week, a `type="week"` date picker, and the next week are in that order. The selected week is the Sunday the picker returns. Date math is done with dayjs. The column shows the month and day next to the day name. The grid is seven days, Sunday–Saturday.

The server state is in TanStack Query (`week`). The draft is component state and holds seconds. Below the row is the project name. A new row is chosen from the selected project's pool or typed. When the picker opens, the first item list has already loaded. Search goes to the `time/entries` endpoint at three characters. Adding is enabled while the typed text is not empty. The description is not edited in the grid. After selection, the title is not renamed in the grid. The cell shows hours: step `0.25`, maximum `24`, no step button. An empty cell shows `-` and no day is written to the body. `7200` seconds show as `2`, `5400` seconds as `1.5` hours. The save body sends the date key and seconds. Dirty state is the comparison between the normalized draft and the last loaded view. The unsaved-changes warning is shown with `NAlert`.

Save makes one `PUT`. The button is enabled only when dirty and is busy until the request finishes. On success, `useMessage().success` runs once, the warning goes away, and the response is the new view. On error the draft and the warning remain; the translated code stays on the page.

Changing the week is on the same route, so the leave guard does not run. If the draft is dirty, Naive `useDialog` asks for confirmation; if the user cancels, the query does not change. When leaving the route, `onBeforeRouteLeave` uses the same confirmation. Reload and tab close ask through `beforeunload`; that text belongs to the browser, and the translated text is in the app dialog.

`en` and `tr`: the grid, day names, save, unsaved warning, confirmation, success. `VALIDATION_FAILED` and `PROJECT_NOT_FOUND` are the existing error texts.

### API module and Bruno

The controller holds no business rules. The service uses Prisma. Migrations are generated only with `pnpm --filter @abinest/api db:create-migration -- --name add-timesheet` and are not applied.

Bruno: `bruno/projects/time-get.bru` and `bruno/projects/time-save.bru`. `{{baseUrl}}`, `{{accessToken}}`, `{{projectSlug}}`.

Service tests follow the `projects.service.spec.ts` pattern: Prisma mock, schema bounds, rows from all projects, an empty week for a caller with no memberships, no write to a foreign project, and a rejected save does not call the write. The `MEMBER` row is test data; it is not created over HTTP.

## Risks / Trade-offs

- [Two saves interleave] → The membership row is locked with `FOR UPDATE`. The last save to complete stays; there is no version error.
- [Another member's rows get mixed in] → The week view reads only the caller's durations.
- [Floating-point hours produce seconds] → The draft keeps seconds. The cell shows hours in quarter-hour steps.
- [The `beforeunload` text is not translated] → The in-app confirmation is translated. The browser close text belongs to the browser.
- [`MEMBER` cannot be created over HTTP] → Admin and member scenarios are set up in tests with membership rows.

## Migration Plan

1. Add the schema and generate a create-only migration. Do not apply the migration.
2. Ship the contract, API and panel together. Old clients do not call these endpoints.
3. Rolling back drops the new tables. Project and membership data are not linked to these tables.
