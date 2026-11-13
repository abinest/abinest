## ADDED Requirements

### Requirement: Plugin watching is a host config
The API MUST read boolean `PLUGINS_WATCH` through its typed config. When it is unset, it MUST default to true if `NODE_ENV` is `development` and to false if `NODE_ENV` is `production` or `test`. An explicit value MUST win in every environment. When it is false, the host MUST NOT watch plugin files.

#### Scenario: Development defaults to watching
- **WHEN** the API starts with `NODE_ENV` `development` and `PLUGINS_WATCH` unset
- **THEN** the host watches plugin files

#### Scenario: Production and test default to not watching
- **WHEN** the API starts with `NODE_ENV` `production` or `test` and `PLUGINS_WATCH` unset
- **THEN** the host does not watch plugin files

#### Scenario: Explicit value wins
- **WHEN** the API starts with `NODE_ENV` `development` and `PLUGINS_WATCH` set to false
- **THEN** the host does not watch plugin files

### Requirement: Changed plugin build reloads that plugin
While watching is on, the host MUST watch each discovered plugin's `dist/index.js` and `plugin.json`. After a change, once the files have been quiet for a short debounce, the host MUST reload that plugin only: stop its worker, re-read its manifest from disk, and start a new worker from the current files. Other plugins MUST NOT be stopped or restarted.

#### Scenario: Rebuilt dist takes effect without API restart
- **WHEN** hello is running, `dist/index.js` is rewritten and the API process is not restarted
- **THEN** after the reload a session GET to a route registered by the new build is served by the new code

#### Scenario: Burst of writes causes one reload
- **WHEN** `dist/index.js` is rewritten several times within the debounce window
- **THEN** the plugin is reloaded once, from the last written files

#### Scenario: Other plugins keep running
- **WHEN** two plugins are running and only one plugin's `dist/index.js` changes
- **THEN** the other plugin's worker stays running and keeps serving its routes

#### Scenario: Manifest change is applied
- **WHEN** a running plugin's `plugin.json` `persona.name` changes
- **THEN** after the reload the persona user has the new name and `version` in the admin list is the new manifest version

### Requirement: Reloads of one plugin are serialized
At most one reload of a given plugin MUST run at a time. Changes that arrive while a reload is running MUST result in exactly one further reload after it finishes.

#### Scenario: Change during reload
- **WHEN** a reload of hello is in progress and `dist/index.js` changes again
- **THEN** the current reload completes and then one more reload runs from the latest files

### Requirement: Reload does not run plugin migrations
A reload MUST create the plugin's schema when its manifest `storage` is true and MUST pass `db.migrate` false to the new worker. A start from boot or from enabling the plugin via PATCH MUST keep passing `db.migrate` true as before.

#### Scenario: Reload passes migrate false
- **WHEN** hello (`storage` true) is reloaded
- **THEN** the new `start` receives `db.migrate` false and no migration is applied

#### Scenario: Enable still migrates
- **WHEN** hello is disabled and then enabled via PATCH
- **THEN** the new `start` receives `db.migrate` true and pending migrations are applied

### Requirement: Reload respects enabled and failure state
Reload MUST NOT start a plugin whose install row is disabled. A reload whose new worker fails to start MUST leave the plugin not running, MUST leave `enabled` unchanged, MUST keep the API up, and MUST log the failure. The next file change MUST attempt a reload again, including when the previous worker had already died.

#### Scenario: Disabled plugin is not started by a file change
- **WHEN** hello is disabled and its `dist/index.js` changes
- **THEN** hello is not started and its routes are not served

#### Scenario: Broken build then fixed build
- **WHEN** a rebuilt `dist/index.js` makes `start` throw, and a later rebuild is valid
- **THEN** after the first reload hello is not running with `enabled` still true, and after the second reload hello is running again

## MODIFIED Requirements

### Requirement: Plugin schema is created then migrated before start
Before calling `start` for an enabled plugin whose manifest `storage` is true, the host MUST create Postgres schema `plugin_<id>` if missing. On boot and on enable it MUST pass `db.migrate` true; on a reload it MUST pass `db.migrate` false. The plugin MUST apply its pending Prisma migrations in `start` (SDK `runPrismaMigration`) before serving routes whenever `db.migrate` is true. The plugin's `_prisma_migrations` table MUST live in that schema. The host MUST NOT spawn `migrate deploy`. When `storage` is omitted or false the host MUST NOT create a schema, MUST pass `db.migrate` false, and MUST still `start`.

#### Scenario: First hello start creates schema and table
- **WHEN** hello is enabled with `storage` true and `plugin_hello` does not exist
- **THEN** `plugin_hello` exists, hello `start` runs with `db.migrate` true, and `hello_calls` exists before hello serves routes

#### Scenario: Storage false skips schema
- **WHEN** an enabled plugin has `dist/index.js` and `storage` false or omitted
- **THEN** the host does not create a plugin schema for it and `start` still runs

#### Scenario: Reload keeps the schema and skips migrations
- **WHEN** hello (`storage` true) is reloaded
- **THEN** `plugin_hello` still exists and `start` runs with `db.migrate` false

### Requirement: Host does not recycle plugins on dist change
With watching off, the host MUST NOT watch plugin files and MUST NOT stop then start a plugin because `dist/index.js` changed; a replaced dist MUST take effect only after the API process starts again. With watching on, a changed `dist/index.js` or `plugin.json` MUST reload that plugin as specified by "Changed plugin build reloads that plugin".

#### Scenario: Same process keeps old handles
- **WHEN** watching is off, hello is running, and its `dist/index.js` is replaced without restarting the API process
- **THEN** a session GET to `/api/v1/ext/hello/ping` still uses the handle from the previous `start`

#### Scenario: Watching on replaces handles
- **WHEN** watching is on, hello is running, and its `dist/index.js` is replaced
- **THEN** after the reload a session GET to `/api/v1/ext/hello/ping` uses the handle from the new `start`

### Requirement: API scripts do not watch plugin files
The API `dev`, `start:debug`, `start`, and `start:prod` scripts MUST NOT restart the API process for changes in `PLUGINS_DIR` or first-party plugin source. The root `pnpm dev` MUST run only the API and the panel and MUST NOT run plugin bundler watchers; a developer who wants source changes rebuilt runs the plugin's own `dev` script. Production and test starts MUST NOT watch plugin files by default.

#### Scenario: Development start does not watch hello source
- **WHEN** the API `dev` script is running and hello `src` changes
- **THEN** the API process keeps running without restarting for that change

#### Scenario: Root dev does not build plugins
- **WHEN** the root `pnpm dev` is running and hello `src` changes
- **THEN** `plugins/hello/dist/index.js` is not rewritten unless hello's own `dev` script is running

#### Scenario: Production does not watch plugin source
- **WHEN** the API is in production with `PLUGINS_WATCH` unset and hello `dist/index.js` changes
- **THEN** the API process keeps running and hello keeps its previous handles
