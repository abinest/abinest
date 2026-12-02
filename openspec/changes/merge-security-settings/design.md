# Design

## Context

Settings groups are entries of one registry in `packages/contracts`; the API, the patch route and the panel
derive from it, and each group is one `system_settings` row keyed by its name. The password complexity
function and the `passwordPolicy` object of `GET /system/public` use unprefixed field names.

## Goals / Non-Goals

**Goals:** one `security` group with no behaviour change.

**Non-Goals:** new limits (#43), merging `access`, carrying stored values over, renaming the section
components or their locale namespaces, changing the public settings shape.

## Decisions

- **Flat fields with a `password` prefix**, not a nested `password` object. The patch route merges one level
  deep and the panel tracks edits per field, so nesting would need both to change.
- **`passwordComplexitySchema` stays unprefixed.** It is shared with the public payload and the panel's live
  rules. One function in contracts maps the `security` fields to that shape; the API password checks, the
  public settings and the panel's fallback defaults all use it. Renaming the shared schema would change the public contract.
- **No data migration.** The groups are unreleased; the old rows are ignored.
- **Panel sections keep their own drafts on the shared group.** Each patches only its changed fields, and the
  save bar already saves entries one at a time, so writes to `security` do not overwrite each other. Merging
  the sections into one draft is not needed.
- **Tab key, URL and component become `security` / `SecuritySettingsTab`**, with no redirect from
  `?tab=authentication` because the tab is unreleased.
- **Saving `security` also invalidates the public settings query**, since the group now feeds the public
  password rules.

## Risks / Trade-offs

- One invalid stored field resets the whole group, which now includes expiry (default 90 days) and email
  verification (default off) → accepted in #53; writes are validated, so this needs a hand-edited row.
- Builds from `main` lose their stored values → the changeset says so.
