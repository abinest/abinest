---
"@abinest/cli": patch
---

`abinest create` now gives a plugin that opts into OpenSpec the template's own `openspec/config.yaml`, with the shared project rules, instead of the empty default that `openspec init` writes. Declining OpenSpec still leaves no `openspec/` folder.
