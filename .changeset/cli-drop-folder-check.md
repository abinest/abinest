---
"@abinest/cli": minor
---

`abinest build`, `abinest watch` and `abinest pack` no longer require the plugin folder name to equal the `plugin.json` `id`, so a plugin can live in a repository with any name. The host still requires the folder name under `PLUGINS_DIR` to equal the `id`.
