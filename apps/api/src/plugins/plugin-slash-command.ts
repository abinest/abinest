import { PLUGIN_ID_PATTERN } from "@abinest/plugin-sdk-server";

/** Parse a chat body into a slash command name plus trimmed args, or undefined. */
export function parseSlashCommand(body: string): { name: string; args: string } | undefined {
  const trimmed = body.trim();
  if (!trimmed.startsWith("/")) {
    return undefined;
  }
  const rest = trimmed.slice(1);
  const space = rest.search(/\s/);
  const name = space === -1 ? rest : rest.slice(0, space);
  if (!PLUGIN_ID_PATTERN.test(name) || name.length > 64) {
    return undefined;
  }
  const args = space === -1 ? "" : rest.slice(space).trim();
  return { name, args };
}
