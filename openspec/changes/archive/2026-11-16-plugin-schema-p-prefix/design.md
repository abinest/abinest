## Context

`pluginPostgresSchema` in `apps/api/src/plugins/plugin-schema.ts` is the single place that maps a plugin id to a Postgres schema. `PluginHost` calls it, creates the schema, and passes `db.schema` / `db.url` to the plugin; plugins and the SDK never build the name themselves.

## Goals / Non-Goals

**Goals:** rename the prefix to `p_` everywhere the host derives or validates it.
**Non-Goals:** migrating data from `plugin_<id>`, changing the id pattern, handling the 63-byte identifier limit.

## Decisions

- **Keep hyphen -> underscore.** `p_my_bot` instead of `p_my-bot`: avoids quoting and `?schema=` URL pitfalls. Collisions are impossible because the id pattern forbids `_`.
- **No rename/backfill.** Matches the existing "no backfill" rule and avoids permanent migration code. Cost: old data is orphaned; acceptable only if no real data exists (open assumption).
- **Update `PLUGIN_SCHEMA_PATTERN` to `^p_[a-z][a-z0-9_]*$`** so validation matches the new prefix.

## Risks / Trade-offs

- Existing `plugin_<id>` data silently orphaned -> mitigate by confirming no live data, or add a one-off `ALTER SCHEMA ... RENAME` later.
- 63-byte limit: ids up to 64 chars can still exceed it (`p_` + 64 = 66). Pre-existing issue, now less severe but not fixed.
