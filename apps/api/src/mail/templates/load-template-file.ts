import { readFileSync } from "node:fs";

const cache = new Map<string, string>();

/**
 * Reads a template asset by absolute path (typically `join(__dirname, "template.mjml")`
 * from a per-template folder). Nest copies assets into `dist` via nest-cli.json.
 */
export function loadTemplateFile(absolutePath: string): string {
  const cached = cache.get(absolutePath);
  if (cached !== undefined) {
    return cached;
  }

  const content = readFileSync(absolutePath, "utf8");
  cache.set(absolutePath, content);
  return content;
}
