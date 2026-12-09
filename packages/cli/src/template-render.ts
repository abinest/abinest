import { cp, lstat, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

import { z } from "zod";

export class TemplateRenderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TemplateRenderError";
  }
}

const TEMPLATE_FILE = "template.json";
const SUPPORTED_FORMAT = 1;
const INITIAL_VERSION = "0.1.0";
const PERSONA_MAX_LENGTH = 120;
// Characters that would break out of the string or template literal a persona is rendered into.
const PERSONA_FORBIDDEN = /["'`\\$]|\p{Cc}/u;

const featureSchema = z.object({
  paths: z.array(z.string()).default([]),
  dependencies: z.array(z.string()).default([]),
  devDependencies: z.array(z.string()).default([]),
  scripts: z.record(z.string(), z.string().nullable()).default({}),
});

const templateManifestSchema = z.object({
  formatVersion: z.literal(SUPPORTED_FORMAT),
  tokens: z.object({
    id: z.string().min(1),
    schema: z.string().min(1),
    pascal: z.string().min(1),
    camel: z.string().min(1),
    persona: z.string().min(1),
  }),
  templateOnly: z.array(z.string()).default([]),
  rename: z.record(z.string(), z.string()).default({}),
  features: z.record(z.string(), featureSchema).default({}),
});

export type TemplateManifest = z.output<typeof templateManifestSchema>;

export interface RenderAnswers {
  id: string;
  persona: string;
  storage: boolean;
  openspec: boolean;
}

export async function readTemplateManifest(sourceDir: string): Promise<TemplateManifest> {
  let raw: string;
  try {
    raw = await readFile(join(sourceDir, TEMPLATE_FILE), "utf8");
  } catch {
    throw new TemplateRenderError(`template has no ${TEMPLATE_FILE}`);
  }
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new TemplateRenderError(`${TEMPLATE_FILE} is not valid JSON`);
  }
  const version = (json as { formatVersion?: unknown } | null)?.formatVersion;
  if (version !== SUPPORTED_FORMAT) {
    throw new TemplateRenderError(
      `${TEMPLATE_FILE} formatVersion ${String(version)} is not supported; ` +
        "update @abinest/cli or pass an older --ref",
    );
  }
  const parsed = templateManifestSchema.safeParse(json);
  if (!parsed.success) {
    throw new TemplateRenderError(`${TEMPLATE_FILE} is invalid: ${parsed.error.message}`);
  }
  return parsed.data;
}

export interface DerivedNames {
  id: string;
  schema: string;
  pascal: string;
  camel: string;
  persona: string;
}

export function deriveNames(id: string, persona?: string): DerivedNames {
  const pascal = id
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
  return {
    id,
    schema: `p_${id.replaceAll("-", "_")}`,
    pascal,
    camel: pascal.charAt(0).toLowerCase() + pascal.slice(1),
    persona: persona ?? defaultPersona(id),
  };
}

export function defaultPersona(id: string): string {
  return id
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function validatePersona(persona: string): string | undefined {
  if (persona.trim().length === 0 || persona.length > PERSONA_MAX_LENGTH) {
    return `must be 1 to ${String(PERSONA_MAX_LENGTH)} characters`;
  }
  if (PERSONA_FORBIDDEN.test(persona)) {
    return "must not contain quotes, backticks, backslashes, $ or control characters";
  }
  return undefined;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function createTokenReplacer(
  tokens: TemplateManifest["tokens"],
  names: DerivedNames,
): (text: string) => string {
  const pairs: [string, string][] = [
    [tokens.schema, names.schema],
    [tokens.id, names.id],
    [tokens.persona, names.persona],
    [tokens.pascal, names.pascal],
    [tokens.camel, names.camel],
  ];
  pairs.sort((a, b) => b[0].length - a[0].length);
  const lookup = new Map(pairs);
  const pattern = new RegExp(pairs.map(([token]) => escapeRegExp(token)).join("|"), "g");
  return (text) => text.replace(pattern, (match) => lookup.get(match) ?? match);
}

const MARKER = /^\s*(?:\/\/|\/\*|<!--|--|#)\s*#(end)?region\s+([A-Za-z0-9_-]+)\s*(?:\*\/|-->)?\s*$/;

export function applyRegions(
  text: string,
  features: ReadonlyMap<string, boolean>,
  file = "file",
): string {
  if (!text.includes("region")) {
    return text;
  }
  const lines = text.split("\n");
  const out: string[] = [];
  let open: { name: string; keep: boolean } | null = null;
  let removed = false;
  let afterRemoval = false;

  for (const [index, line] of lines.entries()) {
    const match = MARKER.exec(line);
    if (match) {
      const [, isEnd, name = ""] = match;
      if (isEnd) {
        if (open?.name !== name) {
          throw new TemplateRenderError(
            `${file}:${String(index + 1)}: unbalanced #endregion ${name}`,
          );
        }
        if (!open.keep) {
          removed = true;
          afterRemoval = true;
        }
        open = null;
        continue;
      }
      if (open) {
        throw new TemplateRenderError(`${file}:${String(index + 1)}: nested #region ${name}`);
      }
      const enabled = features.get(name);
      if (enabled === undefined) {
        throw new TemplateRenderError(`${file}:${String(index + 1)}: unknown region ${name}`);
      }
      open = { name, keep: enabled };
      continue;
    }
    if (open && !open.keep) {
      continue;
    }
    if (afterRemoval) {
      afterRemoval = false;
      const previous = out[out.length - 1];
      if (line.trim() === "" && (previous === undefined || previous.trim() === "")) {
        continue;
      }
    }
    out.push(line);
  }

  if (open) {
    throw new TemplateRenderError(`${file}: unterminated #region ${open.name}`);
  }
  if (removed) {
    while (
      out.length > 1 &&
      out[out.length - 1]?.trim() === "" &&
      out[out.length - 2]?.trim() === ""
    ) {
      out.pop();
    }
  }
  return out.join("\n");
}

function insideRoot(root: string, path: string): string {
  const full = resolve(root, path);
  const rel = relative(root, full);
  if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) {
    throw new TemplateRenderError(`path escapes the template: ${path}`);
  }
  return full;
}

async function listFiles(root: string, dir = root): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isSymbolicLink()) {
      throw new TemplateRenderError(`symbolic links are not supported: ${relative(root, full)}`);
    }
    if (entry.isDirectory()) {
      files.push(...(await listFiles(root, full)));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files;
}

function decodeText(buffer: Buffer): string | null {
  if (buffer.includes(0)) {
    return null;
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return null;
  }
}

async function editJson(
  path: string,
  edit: (json: Record<string, unknown>) => void,
): Promise<void> {
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(await readFile(path, "utf8")) as Record<string, unknown>;
  } catch {
    throw new TemplateRenderError(`${relative(dirname(path), path)} is missing or not valid JSON`);
  }
  edit(json);
  await writeFile(path, `${JSON.stringify(json, null, 2)}\n`);
}

function stripDependencies(pkg: Record<string, unknown>, key: string, names: string[]): void {
  const deps = pkg[key];
  if (deps && typeof deps === "object") {
    for (const name of names) {
      Reflect.deleteProperty(deps, name);
    }
  }
}

function applyFeatureOff(
  pkg: Record<string, unknown>,
  feature: TemplateManifest["features"][string],
): void {
  stripDependencies(pkg, "dependencies", feature.dependencies);
  stripDependencies(pkg, "devDependencies", feature.devDependencies);
  const scripts = (pkg.scripts ?? {}) as Record<string, unknown>;
  for (const [name, value] of Object.entries(feature.scripts)) {
    if (value === null) {
      Reflect.deleteProperty(scripts, name);
    } else {
      scripts[name] = value;
    }
  }
}

/**
 * Renders the template in `sourceDir` into `outDir`, which must not exist or must be empty.
 * Pure file-system work: no prompts, no network, no child processes.
 */
export async function renderTemplate(
  sourceDir: string,
  outDir: string,
  answers: RenderAnswers,
): Promise<void> {
  const personaProblem = validatePersona(answers.persona);
  if (personaProblem) {
    throw new TemplateRenderError(`persona name ${personaProblem}`);
  }
  const manifest = await readTemplateManifest(sourceDir);
  const names = deriveNames(answers.id, answers.persona);
  const replace = createTokenReplacer(manifest.tokens, names);
  const choices: Record<string, boolean> = { storage: answers.storage, openspec: answers.openspec };
  const enabled = new Map(
    Object.keys(manifest.features).map((name) => [name, choices[name] ?? false]),
  );

  await mkdir(outDir, { recursive: true });
  await cp(sourceDir, outDir, {
    recursive: true,
    filter: (source) => {
      const base = source.split(sep).pop();
      return base !== ".git" && base !== "node_modules";
    },
  });

  const pkgPath = join(outDir, "package.json");
  for (const [name, feature] of Object.entries(manifest.features)) {
    if (enabled.get(name)) {
      continue;
    }
    for (const path of feature.paths) {
      await rm(insideRoot(outDir, path), { recursive: true, force: true });
    }
    await editJson(pkgPath, (pkg) => {
      applyFeatureOff(pkg, feature);
    });
  }

  for (const path of manifest.templateOnly) {
    await rm(insideRoot(outDir, path), { recursive: true, force: true });
  }
  for (const [from, to] of Object.entries(manifest.rename)) {
    const target = insideRoot(outDir, to);
    await rm(target, { recursive: true, force: true });
    await rename(insideRoot(outDir, from), target);
  }

  for (const file of await listFiles(outDir)) {
    const rel = relative(outDir, file);
    const text = decodeText(await readFile(file));
    if (text !== null) {
      const next = replace(applyRegions(text, enabled, rel));
      if (next !== text) {
        await writeFile(file, next);
      }
    }
    const renamed = replace(rel);
    if (renamed !== rel) {
      const target = join(outDir, renamed);
      await mkdir(dirname(target), { recursive: true });
      await rename(file, target);
    }
  }
  await removeEmptyDirs(outDir);

  await editJson(join(outDir, "plugin.json"), (manifestJson) => {
    manifestJson.id = names.id;
    manifestJson.version = INITIAL_VERSION;
    manifestJson.persona = { ...(manifestJson.persona as object), name: names.persona };
    manifestJson.ui = true;
    manifestJson.storage = answers.storage;
  });
  await editJson(pkgPath, (pkg) => {
    pkg.name = names.id;
    pkg.version = INITIAL_VERSION;
  });
}

async function removeEmptyDirs(dir: string): Promise<void> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      const full = join(dir, entry.name);
      await removeEmptyDirs(full);
      if ((await readdir(full)).length === 0) {
        await rm(full, { recursive: true });
      }
    }
  }
}

export async function pathExists(path: string): Promise<boolean> {
  return lstat(path).then(
    () => true,
    () => false,
  );
}
