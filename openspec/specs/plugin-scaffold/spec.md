# plugin-scaffold Specification

## Purpose

Lets a plugin author create a new, buildable plugin project from the official `abinest/plugin-template` repository with one `abinest create` command, without renaming ids, schema names or files by hand.

## Requirements

### Requirement: Create validates the plugin id
`abinest create <id>` MUST check an explicit `<id>` against the manifest id rules: the `PLUGIN_ID_PATTERN` from `@abinest/contracts` and a length of 1 to 64. A missing or invalid id MUST exit non-zero with a message that names the rule. It MUST NOT prompt, download or write anything.

#### Scenario: Valid id
- **WHEN** the author runs `abinest create poll-plugin`
- **THEN** the command continues to the target folder check

#### Scenario: Invalid id
- **WHEN** the author runs `abinest create Poll_Plugin`
- **THEN** the command exits non-zero, explains the id rule, and creates no folder

#### Scenario: Missing id
- **WHEN** the author runs `abinest create` with no id
- **THEN** the command prints the usage line and exits non-zero

### Requirement: Create writes into an empty target folder
The target folder MUST be `<cwd>/<id>`, or the path given with `--dir <path>` resolved against the working directory. The target MAY be missing, or an existing directory that is empty or holds only a `.git` entry. Otherwise the command MUST exit non-zero before prompting or downloading, and MUST NOT change it. `--dir` without a value MUST be a usage error.

#### Scenario: Default target
- **WHEN** the author runs `abinest create poll-plugin` in `/work` and `/work/poll-plugin` does not exist
- **THEN** the plugin is written to `/work/poll-plugin`

#### Scenario: Existing non-empty target
- **WHEN** `/work/poll-plugin` already contains a file other than `.git`
- **THEN** the command exits non-zero, names the folder, and leaves its content unchanged

#### Scenario: Freshly cloned repository
- **WHEN** `/work/poll-plugin` exists and contains only `.git`
- **THEN** the plugin is written into it and `.git` is left untouched

#### Scenario: Custom target
- **WHEN** the author runs `abinest create poll-plugin --dir plugins/poll`
- **THEN** the plugin is written to `<cwd>/plugins/poll` and its `plugin.json` id is still `poll-plugin`

### Requirement: Create can use the current folder
`abinest create .` MUST create the plugin in the working directory and use the directory's name as the plugin id. That name MUST pass the same id rules as an explicit id; otherwise the command MUST exit non-zero, name the folder and the rule, and say to rename the folder or pass an id. `.` combined with `--dir` MUST be a usage error. The target rules for an existing folder apply to the working directory.

#### Scenario: Id from the folder name
- **WHEN** the author runs `abinest create .` inside an empty folder named `poll-plugin`
- **THEN** the plugin is written into that folder and its `plugin.json` id is `poll-plugin`

#### Scenario: Folder with only a git repository
- **WHEN** the author runs `abinest create .` inside a folder named `poll-plugin` that contains only `.git`
- **THEN** the plugin files are written into it and `.git` is left untouched

#### Scenario: Folder name is not a valid id
- **WHEN** the author runs `abinest create .` inside a folder named `My_Plugin`
- **THEN** the command exits non-zero, names the folder and the id rule, suggests renaming it or passing an id, and writes nothing

#### Scenario: Dot with --dir
- **WHEN** the author runs `abinest create . --dir other`
- **THEN** the command prints the usage line and exits non-zero

### Requirement: Create asks for persona, storage and OpenSpec
The command MUST ask, in order: the persona name (default: the id's words title-cased, so `poll-plugin` becomes `Poll Plugin`), whether the plugin needs storage (default no), and whether to set up OpenSpec (default no). An empty answer MUST take the default. If standard input is not a terminal, the command MUST exit non-zero before downloading.

#### Scenario: Defaults accepted
- **WHEN** the author presses Enter at every prompt for id `poll-plugin`
- **THEN** the persona name is `Poll Plugin`, storage is off and OpenSpec is skipped

#### Scenario: Not a terminal
- **WHEN** the command runs with standard input redirected from a file
- **THEN** it exits non-zero with a message that it needs an interactive terminal, and creates no folder

#### Scenario: Author cancels a prompt
- **WHEN** the author presses Ctrl+C at any prompt
- **THEN** the command prints that it was cancelled, exits non-zero, downloads nothing and creates no folder

### Requirement: Persona name is limited to safe characters
The persona name MUST be 1 to 120 characters and MUST NOT contain quotes, backticks, backslashes, `$` or control characters, because it is written into code and JSON. An invalid name MUST be refused before anything is downloaded.

#### Scenario: Persona with unsafe characters
- **WHEN** the author enters a persona name that contains a backtick
- **THEN** the prompt reports the problem and asks again, or the command exits non-zero, and nothing is downloaded

### Requirement: Create downloads the template from GitHub
The command MUST download the tarball of `abinest/plugin-template` at ref `main`, or at the ref given with `--ref <ref>`, from GitHub. A network error or a non-success HTTP status MUST exit non-zero with a message naming the ref, and MUST NOT leave a target folder behind.

#### Scenario: Default ref
- **WHEN** the author runs `abinest create poll-plugin` with no `--ref`
- **THEN** the template is taken from the `main` branch of `abinest/plugin-template`

#### Scenario: Unknown ref
- **WHEN** the author runs `abinest create poll-plugin --ref no-such-tag`
- **THEN** the command exits non-zero, names `no-such-tag`, and no target folder exists afterwards

### Requirement: Create authenticates the download when a token is set
When `GITHUB_TOKEN`, `GH_TOKEN` or `NODE_AUTH_TOKEN` is set and not empty, the command MUST use the first of them in that order as a bearer token for the download, so a private template repository can be read. Without any of them the download MUST be anonymous. The token MUST NOT be printed or written to disk. When the download is refused with 401, 403 or 404, the message MUST say whether a token was sent and that the repository may need to be readable with it.

#### Scenario: Token set
- **WHEN** `GITHUB_TOKEN` is set and the author runs `abinest create poll-plugin`
- **THEN** the template request carries that token as a bearer credential

#### Scenario: No token
- **WHEN** none of the three variables is set
- **THEN** the template request carries no credential

#### Scenario: Refused without a token
- **WHEN** the template repository is private, no token is set and GitHub answers 404
- **THEN** the command exits non-zero, names the ref, and says that no token was sent and which variables it reads

#### Scenario: Refused with a token
- **WHEN** a token is set but GitHub answers 404
- **THEN** the command exits non-zero, says that a token was sent, that it needs read access to the repository contents, and does not print the token

### Requirement: Template declares its render contract
The template root MUST contain `template.json` with `formatVersion` `1`, the tokens to replace, and an optional `storage` feature listing its paths, dependencies and scripts. The command MUST exit non-zero, leaving no target folder, when `template.json` is missing, invalid or has another `formatVersion`.

#### Scenario: Missing contract
- **WHEN** the downloaded template has no `template.json`
- **THEN** the command exits non-zero with a message naming `template.json`, and no target folder exists afterwards

#### Scenario: Newer format
- **WHEN** the template's `template.json` has `formatVersion` `2`
- **THEN** the command exits non-zero and tells the author to update `@abinest/cli` or pass an older `--ref`

### Requirement: Create replaces the template tokens
In every file's content and every file and folder name, the command MUST replace the id token with the new id, the schema token with `p_` plus the id with `-` replaced by `_`, the PascalCase and camelCase tokens with those forms of the id, and the persona token with the persona name. No template token MUST remain in the output.

#### Scenario: Schema name follows the id
- **WHEN** the author creates `poll-plugin` with storage on
- **THEN** `prisma/schema.prisma` and the migration SQL use `p_poll_plugin`, and no file contains `p_plugin_template`

#### Scenario: Identifiers follow the id
- **WHEN** the author creates `poll-plugin`
- **THEN** source identifiers use `PollPlugin` and `pollPlugin`, the slash command is `poll-plugin`, and no file or path contains `plugin-template`, `PluginTemplate` or `pluginTemplate`

### Requirement: Created manifest and package start at 0.1.0
The output `plugin.json` MUST have the new `id`, `version` `0.1.0`, the chosen `persona.name`, `ui` `true`, and `storage` set to the storage answer. The output `package.json` MUST have `name` equal to the id and `version` `0.1.0`. `CHANGELOG.md` MUST have no release entries.

#### Scenario: Manifest without storage
- **WHEN** the author creates `poll-plugin` with persona `Poll` and storage off
- **THEN** `plugin.json` has `id` `poll-plugin`, `version` `0.1.0`, `persona.name` `Poll`, `ui` `true` and `storage` `false`

### Requirement: Created plugin always has a route, a command and a panel slot
Regardless of the answers, the output MUST register one session-authenticated route, one slash command named after the id, and one component in a panel slot. It MUST include a test file that covers the route and the command.

#### Scenario: Minimal plugin
- **WHEN** the author creates `poll-plugin` with storage off
- **THEN** the server entry registers a session route and the `poll-plugin` command, and the panel entry registers a component in `room.header.actions`

### Requirement: Storage off removes every storage part
When storage is off, the output MUST NOT contain the storage feature's paths, dependencies or scripts. Source blocks marked for storage MUST be removed with their markers, and no file may reference Prisma or the plugin database. When storage is on, the blocks MUST stay and only their marker lines MUST be removed.

#### Scenario: Storage off
- **WHEN** the author creates `poll-plugin` with storage off
- **THEN** there is no `prisma/` folder, `prisma.config.ts` or database client module, `package.json` has no Prisma or `pg` dependency and no `db:generate` script, and no file contains a storage marker

#### Scenario: Storage on
- **WHEN** the author creates `poll-plugin` with storage on
- **THEN** the Prisma schema, its first migration and the database client module are present, the route or command uses storage, and no file contains a storage marker

### Requirement: Create removes template-only files
The output MUST NOT contain `template.json` or any other path that the template's `template.json` marks as template-only.

#### Scenario: Contract file removed
- **WHEN** the author creates any plugin
- **THEN** the target folder has no `template.json`

### Requirement: Create writes the target only after a successful render
The command MUST download and render in a temporary location and move the result to the target only when the render succeeds. When a step before the move fails, the target MUST be in the state it was in before the command ran.

#### Scenario: Render failure
- **WHEN** rendering fails after the download
- **THEN** the command exits non-zero, and the target folder is absent or still holds only what it held before

### Requirement: Create installs, formats and optionally sets up OpenSpec
After moving the output, the command MUST run `pnpm install` in the target, then `pnpm exec prettier --write .` so the output matches the Prettier style. When OpenSpec was chosen, it MUST then run `openspec init` there with interactive input. A failed step MUST print a warning with the command to run by hand, keep the files, and exit `0`. The format step MUST NOT run after a failed install.

#### Scenario: Install fails without a token
- **WHEN** `pnpm install` fails because `NODE_AUTH_TOKEN` is not set
- **THEN** the command prints a warning that names `pnpm install`, keeps the target folder, and exits `0`

#### Scenario: Output is formatted
- **WHEN** `pnpm install` succeeds
- **THEN** `pnpm exec prettier --write .` runs in the target before any `openspec init`, and `pnpm lint` passes in the result

#### Scenario: Install fails so formatting is skipped
- **WHEN** `pnpm install` fails
- **THEN** the command warns to run `pnpm exec prettier --write .` after installing, and does not run it

#### Scenario: OpenSpec chosen
- **WHEN** the author answers yes to OpenSpec
- **THEN** `openspec init` runs in the target folder after `pnpm install`

#### Scenario: OpenSpec declined
- **WHEN** the author answers no to OpenSpec
- **THEN** `openspec init` does not run and the target has no `openspec/` folder

### Requirement: Create prints next steps
On success, the command MUST print the target path and the commands to run next: `cd <folder>` unless the target is the working directory, `pnpm run db:generate` only when storage is on, then `pnpm build` and `pnpm run pack`.

#### Scenario: No cd for the current folder
- **WHEN** the author creates a plugin with `abinest create .`
- **THEN** the printed steps do not include a `cd` line

#### Scenario: Next steps without storage
- **WHEN** the author creates `poll-plugin` with storage off
- **THEN** the printed steps include `pnpm build` and `pnpm run pack`, and do not mention `db:generate`

### Requirement: Create appears in the usage line
`ABINEST_USAGE` MUST list `create <id|.> [--dir <path>] [--ref <ref>]` next to the existing commands.

#### Scenario: Usage text
- **WHEN** the author runs `abinest` with an unknown command
- **THEN** the printed usage includes `create <id|.> [--dir <path>] [--ref <ref>]`

### Requirement: Template repository is a working plugin
`abinest/plugin-template` MUST itself be a valid plugin with id `plugin-template`, storage on and `ui` true. Its `lint`, `typecheck`, `test`, `build` and `pack` scripts MUST pass, and a CI workflow MUST run them on every pull request and on pushes to `main`. Type checking MUST include test files.

#### Scenario: Template CI
- **WHEN** a pull request changes `abinest/plugin-template`
- **THEN** CI installs dependencies, generates the Prisma client, then runs lint, typecheck, test, build and pack, and fails if any of them fails

#### Scenario: Storage-off workflows
- **WHEN** a plugin is created with storage off
- **THEN** its `ci.yml` and `release.yml` contain no step that generates a Prisma client

### Requirement: Rendered plugins pass their own checks
The output of `abinest create` from the current template, with storage on and with storage off, MUST pass `lint`, `typecheck` and `test`. With storage on, `db:generate` must run first. After that, `build` and `pack` MUST also pass.

#### Scenario: Both variants build
- **WHEN** `poll-plugin` is created once with storage on and once with storage off, and dependencies are installed
- **THEN** in each output `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` and `pnpm run pack` succeed
