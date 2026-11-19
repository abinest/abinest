---
"@abinest/cli": minor
---

Add `abinest create <id>`. It downloads the `abinest/plugin-template` repository, asks for a persona name, whether the plugin needs storage and whether to set up OpenSpec, renders a new plugin folder with the id, schema name and identifiers filled in, and runs `pnpm install`. Pass `.` instead of an id to create the plugin in the current folder, using the folder name as the id; a folder that holds only `.git` is accepted. The download uses `GITHUB_TOKEN`, `GH_TOKEN` or `NODE_AUTH_TOKEN` when one is set, so a private template repository can be read. Options: `--dir <path>` and `--ref <ref>`. `renderTemplate` is exported for tools that render the template without prompts.
