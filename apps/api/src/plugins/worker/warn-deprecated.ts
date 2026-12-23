import { type HostFns } from "./plugin-worker.protocol";

const reported = new Set<string>();

/**
 * Call it first in a deprecated function of the plugin context. `name` is the function's path in
 * the context, such as `users.search`, and `guidance` is the text of its `@deprecated` tag.
 */
export function warnDeprecated(
  host: Pick<HostFns, "deprecatedCall">,
  name: string,
  guidance: string,
): void {
  // The host also drops repeats; this keeps a loop in a plugin from sending a message per call.
  if (reported.has(name)) {
    return;
  }
  reported.add(name);
  host.deprecatedCall(name, guidance);
}
