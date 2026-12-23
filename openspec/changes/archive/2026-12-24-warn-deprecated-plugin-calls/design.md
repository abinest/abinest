# Design

## Context

See proposal.md for the motivation and the delta specs for the required behavior. These facts constrain the approach:

- `@deprecated` tags are gone after compilation, so the host needs its own mark at run time.
- The server context is built inside the plugin's worker, in `createCtx` of `plugin-worker.entry.ts`. Functions such as `routes.register` never reach the host, so only the worker can see every call.
- A reload starts a new worker, so what a worker remembers does not survive it.
- In the panel, `me`, `avatarUrl` and `openRoom` are shared by all plugins and do not know who calls them. The loader builds each plugin's context and knows its id.
- No context function is deprecated today. ESLint rejects an unused local variable, so the function cannot be prepared as a constant inside `createCtx`.

## Goals / Non-Goals

**Goals:**

- Deprecating a function takes one line in its implementation.
- The same function works anywhere a plugin id or a worker is at hand, including objects that a context function returns.

**Non-Goals:**

- Finding deprecated functions automatically, or checking that a tagged function warns.
- Replacing `warnOnDeprecatedEngines`, which reads the manifest and has its own message.

## Decisions

### Host developers call a function

The first statement of a deprecated context function is a call to `warnDeprecated`. The guidance is the text of the `@deprecated` tag, including its version.

```ts
// apps/api/src/plugins/worker/plugin-worker.entry.ts
search: (query) => {
  warnDeprecated(host, "users.search", "0.4.0 Use `users.find`.");
  return host.searchUsers(query);
},
```

```ts
// apps/panel/src/lib/panel-plugin-loader.ts
avatarUrl: (user, size) => {
  warnDeprecated(entry.pluginId, "avatarUrl", "0.4.0 Use `avatar`.");
  return deps.avatarUrl(user, size);
},
```

The function name is the path in the context, as a plugin author writes it after `app.` or `ctx.`.

**Alternatives considered.**

- *A table of deprecated paths that wraps the context, with a test that compares it with the tags.* It catches a forgotten entry, but adds a second place to maintain and does not reach functions of returned objects, such as a realtime channel.
- *A list generated from the tags during the SDK build.* It has one source, but adds a build output and an export to both SDKs.

### Server: the worker reports, the host logs

```mermaid
sequenceDiagram
  participant P as Plugin code
  participant C as Worker context
  participant W as warnDeprecated (worker)
  participant H as PluginHost (main thread)
  participant L as API log
  P->>C: app.users.search("ada")
  C->>W: warnDeprecated(host, "users.search", guidance)
  alt first call in this worker
    W-)H: deprecatedCall("users.search", guidance)
    alt first report for this plugin and function
      H->>L: warn
    else already logged before a reload
      H->>H: ignore
    end
  else later call
    W->>W: ignore
  end
  C->>H: searchUsers("ada")
  H-->>P: result
```

- `warnDeprecated` lives in its own module, `worker/warn-deprecated.ts`. It takes the host connection as its first argument and remembers the functions it has reported. This keeps a loop in a plugin from sending a message per call.
- `deprecatedCall` is a new function in `HostFns` and is listed in `HOST_EVENT_NAMES`. Like `log`, it is an event, so the worker never waits for it.
- `PluginHost` remembers each pair of plugin and function for the life of the process, as it does for the deprecated engines keys. It logs through `logger.warn`:

  ```
  plugin hello calls the deprecated users.search: 0.4.0 Use `users.find`.
  ```

**Alternative considered.** Sending the text through the existing `log` event needs no new event, but the host then cannot tell the warning from a plugin's own output, and every reload repeats it.

### Panel: a module function

`warnDeprecated(pluginId, name, guidance)` lives in `apps/panel/src/lib/plugin-deprecation.ts`. It remembers the pairs in the module and writes the same text with `console.warn`. The page load is the natural lifetime of the module.

Functions that already know their plugin, such as those of a realtime channel or the `insert` of a composer action, call it directly. For the shared functions, the loader adds the call when it builds the context.

### Tests without a deprecated function

No real function is deprecated for the sake of a test. The tests cover each part instead:

- the worker function with a fake host connection;
- the host's `deprecatedCall`, including a reload between two reports;
- the panel function with a replaced `console.warn`.

The first real deprecation adds a test that calls the function from a plugin.

## Risks / Trade-offs

- **A host developer tags a function and forgets the call.** CI passes and plugin developers see only the editor and build warnings. → The README lists the call as part of the deprecation step, and the skill of #154 can repeat it. Review covers the rest.
- **The guidance is written twice**, in the tag and in the call. → Both stand in the same pull request and use the same text.
- **The path from a real context function to the log is first exercised by the first deprecation.** → Each part is tested, and the event uses the same connection as `log`.
- **A plugin updated while the API runs is not warned again**, even if the new version still uses the function. → Accepted, as for the engines keys. The next restart logs it.
- **`warnDeprecated` has no caller until the first deprecation.** → Intended. #149 is part of 0.3.0, so that the mechanism exists before the first deprecation ships.
