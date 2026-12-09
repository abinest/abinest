import { randomBytes } from "node:crypto";
import { mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import { basename, dirname, join, relative, resolve } from "node:path";

import { PLUGIN_ID_PATTERN } from "@abinest/contracts";

import { type TemplateFetcher } from "./template-fetch.js";
import { defaultPersona, renderTemplate, validatePersona } from "./template-render.js";
import { type CreateUi } from "./ui.js";

export const CREATE_USAGE = "usage: abinest create <id|.> [--dir <path>] [--ref <ref>]\n";

const DEFAULT_REF = "main";
const CURRENT_FOLDER = ".";
// A freshly cloned repository holds only this, and it must survive the move.
const ALLOWED_EXISTING = new Set([".git"]);
const ID_MAX_LENGTH = 64;
// Removing a storage block can leave lines that Prettier would join, so the output is formatted once.
const FORMAT = ["exec", "prettier", "--write", "."];
const FORMAT_LINE = `pnpm ${FORMAT.join(" ")}`;
const OPENSPEC_INIT = ["-y", "@fission-ai/openspec@latest", "init"];

export interface CreateIo {
  ui: CreateUi;
  isTTY: boolean;
  fetchTemplate: TemplateFetcher;
  /** Resolves with the exit code; rejects when the program cannot be started. */
  spawn(command: string, args: string[], cwd: string): Promise<number>;
  stderr: { write(chunk: string): void };
}

export interface CreateArgs {
  id: string;
  dir: string | undefined;
  ref: string;
}

/** `null` means a usage error: no id, an unknown option, an option without a value or `.` with `--dir`. */
export function parseCreateArgs(args: string[]): CreateArgs | null {
  let id: string | undefined;
  let dir: string | undefined;
  let ref = DEFAULT_REF;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? "";
    if (arg === "--dir" || arg === "--ref") {
      const value = args[index + 1];
      if (!value || value.startsWith("-")) {
        return null;
      }
      if (arg === "--dir") {
        dir = value;
      } else {
        ref = value;
      }
      index += 1;
    } else if (arg.startsWith("-") || id !== undefined) {
      return null;
    } else {
      id = arg;
    }
  }
  if (id === undefined || (id === CURRENT_FOLDER && dir !== undefined)) {
    return null;
  }
  return { id, dir, ref };
}

async function canWriteInto(path: string): Promise<boolean> {
  const info = await stat(path).catch(() => null);
  if (!info) {
    return true;
  }
  if (!info.isDirectory()) {
    return false;
  }
  return (await readdir(path)).every((name) => ALLOWED_EXISTING.has(name));
}

async function moveInto(from: string, target: string): Promise<void> {
  const exists = await stat(target).then(
    () => true,
    () => false,
  );
  if (!exists) {
    await rename(from, target);
    return;
  }
  for (const name of await readdir(from)) {
    await rename(join(from, name), join(target, name));
  }
}

export async function runCreate(args: string[], cwd: string, io: CreateIo): Promise<number> {
  const parsed = parseCreateArgs(args);
  if (!parsed) {
    io.stderr.write(CREATE_USAGE);
    return 1;
  }
  const { dir, ref } = parsed;
  const { ui } = io;

  const inCurrentFolder = parsed.id === CURRENT_FOLDER;
  const target = resolve(cwd, inCurrentFolder ? CURRENT_FOLDER : (dir ?? parsed.id));
  const id = inCurrentFolder ? basename(target) : parsed.id;

  if (id.length > ID_MAX_LENGTH || !PLUGIN_ID_PATTERN.test(id)) {
    const rule =
      `use 1 to ${String(ID_MAX_LENGTH)} lowercase letters, digits and ` +
      "single hyphens, starting with a letter";
    io.stderr.write(
      inCurrentFolder
        ? `the folder name "${id}" is not a valid plugin id: ${rule}. ` +
            "Rename the folder, or run abinest create <id>\n"
        : `invalid plugin id "${id}": ${rule}\n`,
    );
    return 1;
  }

  if (!(await canWriteInto(target))) {
    io.stderr.write(`${target} already exists and is not empty\n`);
    return 1;
  }
  if (!io.isTTY) {
    io.stderr.write("abinest create asks questions and needs an interactive terminal\n");
    return 1;
  }

  ui.intro(`Create plugin ${id}`);
  const persona = await ui.text({
    message: "Persona name (the account the plugin writes as)",
    defaultValue: defaultPersona(id),
    validate: (value) => {
      const problem = validatePersona(value);
      return problem ? `Persona name ${problem}` : undefined;
    },
  });
  const storage =
    persona === null
      ? null
      : await ui.confirm({
          message: "Does the plugin need storage (Prisma and its own Postgres schema)?",
          initialValue: false,
        });
  const openspec =
    storage === null
      ? null
      : await ui.confirm({
          message: "Set up OpenSpec in the new project?",
          initialValue: false,
        });
  if (persona === null || storage === null || openspec === null) {
    ui.cancel("Cancelled");
    return 1;
  }

  const work = join(
    dirname(target),
    `.${basename(target)}.abinest-${randomBytes(4).toString("hex")}`,
  );
  const source = join(work, "template");
  const output = join(work, "plugin");
  try {
    await mkdir(source, { recursive: true });

    const download = ui.spinner();
    download.start(`Downloading plugin-template (${ref})`);
    try {
      await io.fetchTemplate(ref, source);
    } catch (error) {
      download.fail("Download failed");
      throw error;
    }
    download.stop("Downloaded plugin-template");

    const render = ui.spinner();
    render.start("Creating the plugin");
    try {
      await renderTemplate(source, output, { id, persona, storage, openspec });
    } catch (error) {
      render.fail("Could not create the plugin");
      throw error;
    }
    render.stop("Created the plugin");

    await mkdir(dirname(target), { recursive: true });
    await moveInto(output, target);
  } catch (error) {
    io.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  } finally {
    await rm(work, { recursive: true, force: true });
  }

  const installed = await runStep(io, "pnpm", ["install"], target);
  if (installed) {
    await runStep(io, "pnpm", FORMAT, target);
  } else {
    io.ui.warn(
      `After installing, run "${FORMAT_LINE}" so the generated files match the Prettier style.`,
    );
  }
  if (openspec) {
    await runStep(io, "npx", OPENSPEC_INIT, target);
  }

  const shown = relative(cwd, target) || ".";
  const steps = shown === "." ? [] : [`cd ${shown}`];
  if (storage) {
    steps.push("pnpm run db:generate");
  }
  steps.push("pnpm build", "pnpm run pack");
  ui.outro(`Created ${id} in ${target}\nNext:\n${steps.map((step) => `  ${step}`).join("\n")}`);
  return 0;
}

async function runStep(
  io: CreateIo,
  command: string,
  args: string[],
  cwd: string,
): Promise<boolean> {
  const line = [command, ...args].join(" ");
  const code = await io.spawn(command, args, cwd).catch(() => -1);
  if (code !== 0) {
    io.ui.warn(`"${line}" failed. Run it yourself in ${cwd}.`);
  }
  return code === 0;
}
