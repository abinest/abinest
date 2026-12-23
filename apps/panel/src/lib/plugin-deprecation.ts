const warned = new Set<string>();

/**
 * Call it first in a deprecated function of the plugin context. `name` is the function's path in
 * the context, such as `api.get`, and `guidance` is the text of its `@deprecated` tag.
 */
export function warnDeprecated(pluginId: string, name: string, guidance: string): void {
  const call = `${pluginId}/${name}`;
  if (warned.has(call)) {
    return;
  }
  warned.add(call);
  console.warn(`plugin ${pluginId} calls the deprecated ${name}: ${guidance}`);
}
