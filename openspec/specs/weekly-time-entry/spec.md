# weekly-time-entry Specification

## Purpose

Defines how a project member writes Sunday–Saturday durations for the work rows in all projects they belong to in the selected week, and saves the week in one go. The project is chosen only when adding a new entry.

## Requirements

### Requirement: Member reads own week grid

An authenticated caller MUST be able to read one week of their own time rows across every project they belong to. The week MUST be identified by any calendar date `YYYY-MM-DD` inside that week. The response MUST include the Sunday that starts the week and the caller's rows for that week. The response MUST NOT include the shared entry catalog and MUST NOT include another member's durations. Each row MUST include that entry id, title, description, the project slug and name, and one field per calendar day that has a duration. The field name MUST be that day as `YYYY-MM-DD`. The field value MUST be the duration in seconds. A day with no duration MUST be absent. A week with no durations, or a caller with no memberships, MUST return an empty row list. A request without a valid session MUST be rejected with `401` and MUST NOT return rows.

#### Scenario: Member reads an empty week

- **WHEN** an authenticated member reads a week in which they have no rows
- **THEN** the system returns that week's Sunday and an empty row list

#### Scenario: Member reads their rows

- **WHEN** an authenticated member reads a week in which they have a row titled `API auth` with `2026-10-13` stored as 7200 seconds
- **THEN** the response includes that row and `2026-10-13` as 7200, and omits days that have no duration

#### Scenario: Rows from every project

- **WHEN** an authenticated member has durations in two projects during the same week
- **THEN** the response includes both rows, each with that project's slug and name

#### Scenario: Member does not receive other rows

- **WHEN** another member has rows in a project the caller belongs to
- **THEN** the response contains only the caller's rows

#### Scenario: Missing session

- **WHEN** a read request has no valid session
- **THEN** the system responds with `401` and does not return rows

### Requirement: Week query is a calendar date

The week value MUST be a calendar date in `YYYY-MM-DD` form. It MUST NOT have to be a Monday. The system MUST resolve that date to the Sunday-starting week that contains it, using the same week start as the panel week picker. A missing week, a date-time, or a non-date MUST be rejected with `422` and `VALIDATION_FAILED` and MUST NOT return or change rows. The date MUST be interpreted as a calendar day, not as an instant, so a timezone offset MUST NOT move the week.

#### Scenario: A mid-week date selects that week

- **WHEN** an authenticated member submits `2026-10-13` as the week
- **THEN** the system reads the week that starts on `2026-10-11`

#### Scenario: Date-time is rejected

- **WHEN** an authenticated member submits a date-time instead of `YYYY-MM-DD`
- **THEN** the system responds with `422` and `VALIDATION_FAILED`

### Requirement: Save replaces the caller's week

An authenticated member MUST be able to save their own week in one operation. The body MUST be that caller's rows for the Sunday-starting week that contains the given date. Each row MUST name the project slug and a title, and MAY have a description and a duration for each of Sunday through Saturday. A title that already exists on that project MUST be reused and MUST NOT create a second entry. A title that does not exist MUST create one shared entry for that project. A successful save MUST make the caller's stored durations for that week, on every project they belong to, match the body: durations omitted from the body MUST be deleted, and another member's durations MUST stay unchanged. Deleting the caller's durations MUST NOT delete the shared entry. The saved title MUST be the trimmed title. A following read MUST return the caller's rows for that week ordered by project name, then title. The success response MUST be the same week view that a following read would return for that caller. An empty row list MUST be a valid save and MUST clear the caller's durations for that week. A request without a valid session MUST be rejected with `401` and MUST NOT change rows. The body MUST NOT select another user. A body that includes a user id, a project the caller has not joined, or a day outside Sunday–Saturday MUST be rejected and MUST NOT change rows. A foreign project MUST be `404` and `PROJECT_NOT_FOUND`. A user id or a day outside the week MUST be `422` and `VALIDATION_FAILED`.

#### Scenario: Save writes the caller's grid

- **WHEN** an authenticated member saves a week with one row titled `API auth` and `2026-10-14` set to 10800 seconds
- **THEN** a following read returns that row with `2026-10-14` as 10800

#### Scenario: Omitted row is deleted

- **WHEN** a member who already has two rows for a week saves a body that contains only one of them
- **THEN** a following read returns only the saved row

#### Scenario: Empty save clears the week

- **WHEN** a member who has rows for a week saves an empty row list
- **THEN** a following read returns no rows for that caller and week, and the shared entry remains

#### Scenario: Existing title is reused

- **WHEN** a member saves a title that already exists on the project
- **THEN** the system records that caller's durations on the existing entry and does not create a second entry

#### Scenario: New title joins the pool

- **WHEN** a member saves a title that does not exist on the project
- **THEN** the system creates one shared entry with that title

#### Scenario: Other members stay unchanged

- **WHEN** a member saves their week while another member has rows in the same week
- **THEN** the other member's rows remain as they were

#### Scenario: Body names another user

- **WHEN** an authenticated member includes a user id in the save body
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and does not change rows

### Requirement: Row title and duration limits

A title MUST be a trimmed string of 1 to 120 characters. Within one save, titles MUST be unique per project after trimming. The same title MAY be saved on two different projects. Comparison MUST be case-sensitive. A description, when present, MUST be a trimmed string of at most 500 characters or null. A blank description MUST be stored as null. When description is omitted, the stored description MUST stay unchanged. A duration, when present, MUST be a positive multiple of 900 seconds and at most 86400 seconds. The key MUST be a `YYYY-MM-DD` day inside the selected week. An absent day MUST store no duration. A missing title, a blank title, a title longer than 120 characters, a duplicate trimmed title, a description longer than 500 characters, a weekday name, a date outside the week, a zero duration, a negative duration, a duration that is not a multiple of 900 seconds, or a duration above 86400 seconds MUST be rejected with `422` and `VALIDATION_FAILED`. A rejected save MUST leave the caller's previously stored week unchanged.

#### Scenario: Title is trimmed and stored

- **WHEN** a member saves a row titled `  API auth  ` with `2026-10-12` set to 7200 seconds
- **THEN** the stored title is `API auth`

#### Scenario: Duplicate titles are rejected

- **WHEN** a member saves two rows for the same project whose trimmed titles are both `API auth`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and leaves the stored week unchanged

#### Scenario: Distinct letter case is allowed

- **WHEN** a member saves two rows titled `API` and `Api` with valid durations
- **THEN** both rows are stored

#### Scenario: Quarter hour is accepted

- **WHEN** a member saves a day as 5400 seconds
- **THEN** a following read returns that day as 5400 seconds

#### Scenario: Ten minutes is rejected

- **WHEN** a member saves a day as 600 seconds
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and leaves the stored week unchanged

#### Scenario: More than 24 hours is rejected

- **WHEN** a member saves a day as 87300 seconds
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and leaves the stored week unchanged

### Requirement: Membership gates a project on the week

The personal week read MUST NOT require a project slug. Saving a row whose project slug does not exist, or which the caller has not joined, MUST produce `404` and `PROJECT_NOT_FOUND` and MUST NOT change rows. Searching entries for a project MUST use `GET /timesheet/projects/:slug/entries` and MUST reject a missing project or a missing membership with `404` and `PROJECT_NOT_FOUND`. A caller whose platform role is `ADMIN` MUST follow the same membership rules. Platform role MUST NOT add another member's rows to the view.

#### Scenario: Non-member cannot write that project

- **WHEN** an authenticated user saves a week row for a project they have not joined
- **THEN** the system responds with `404` and `PROJECT_NOT_FOUND` and does not change any rows

#### Scenario: No memberships

- **WHEN** a caller who belongs to no project reads a week
- **THEN** the system returns that week's Sunday and an empty row list

### Requirement: Panel shows the timesheet week

The panel MUST show a time entry in the main navigation for every signed-in user. That entry MUST open `/time`. The grid MUST show the caller's rows from every project they belong to for the selected week, without a project filter. The caller MUST choose a project only when adding an entry. That project field MUST show a label. A visit to `/projects/:slug/time` MUST open `/time` with that slug selected on the add control and MUST still show rows from every project. Each grid row MUST show the entry title and, under it, the project name. The grid MUST show the columns Sunday through Saturday. Each day column MUST show the weekday name and that day's month and day in the active locale. The caller MUST add a row from a control above the grid, by selecting an existing shared entry or by typing a new title, after a project is chosen. Opening that control MUST show an initial entry list loaded from `GET /timesheet/projects/:slug/entries`. A search MUST be sent only when the typed text has at least 3 characters. A shorter query MUST be rejected with `422` and `VALIDATION_FAILED`. The add control MUST be enabled while a project is chosen and that text is non-empty. The grid MUST NOT edit a description and MUST NOT rename a shared title. The caller MUST be able to remove a row in the draft. Previous week, a week picker, and next week MUST sit in that order. The week picker MUST use Naive UI `type="week"`. Choosing a week MUST select that picker week, and the query MUST store its Sunday. The default week MUST be the week that contains today in the viewer's local calendar. Date arithmetic MUST use dayjs. A duration MUST be edited in hours, in quarter-hour steps, up to 24 hours, without stepper buttons. An empty cell MUST show a dash and MUST NOT be sent as a duration. The panel MUST send durations to the API in seconds, and each saved row MUST name its project slug. A stored 7200 seconds MUST show as 2 hours, and 5400 seconds MUST show as 1.5 hours. The screen MUST show only the caller's rows.

#### Scenario: Member opens their grid

- **WHEN** a member opens the time screen
- **THEN** the screen shows their Sunday–Saturday grid for the current local week, including rows from every project they belong to, and no other member's rows

#### Scenario: Adding an entry asks for a project

- **WHEN** a member adds an entry
- **THEN** they choose the project on that control, and the new row shows the project name under the title

#### Scenario: Member has no projects

- **WHEN** a member opens the time screen and belongs to no project
- **THEN** the grid is empty and the add control has no project to choose

#### Scenario: Empty cell is a dash

- **WHEN** a row has no duration on Thursday
- **THEN** the Thursday cell shows a dash

### Requirement: One save and unsaved-draft warning

The week MUST be saved by one action that submits the caller's draft. The save control MUST stay busy until that write settles and MUST be enabled only while the draft differs from the last loaded or saved week. On success, the panel MUST show one success message naming the save, clear the unsaved warning, and treat the response as the new saved week. On failure, the panel MUST keep the draft, keep the unsaved warning, and show the translated error code in the page flow. While the draft differs, the page MUST show a warning that unsaved changes exist. Changing the selected week or leaving the screen while the draft differs MUST ask for confirmation before the draft is discarded. Changing the project on the add control MUST NOT discard the draft. Declining MUST keep the current week and the draft. Confirming MUST discard the draft and continue the navigation. `PROJECT_NOT_FOUND` and `VALIDATION_FAILED` MUST be shown with the translated message for that code.

#### Scenario: Dirty draft warns and enables save

- **WHEN** the member changes a cell or the set of rows
- **THEN** the page shows an unsaved-changes warning and the save control is enabled

#### Scenario: Successful save clears the warning

- **WHEN** the member saves a valid draft
- **THEN** the save control is busy until the write finishes, one success message appears, and the unsaved warning is gone

#### Scenario: Failed save keeps the draft

- **WHEN** the save fails
- **THEN** the draft and the unsaved warning remain, and the translated error appears in the page flow

#### Scenario: Week change asks before discard

- **WHEN** the member moves to another week while the draft differs and then declines the confirmation
- **THEN** the selected week and the draft stay as they were

#### Scenario: Confirmed leave discards the draft

- **WHEN** the member leaves the screen while the draft differs and confirms the discard
- **THEN** the draft is discarded and the navigation continues
