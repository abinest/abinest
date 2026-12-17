import { execFile } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

import { type PluginManifest, pluginManifestSchema } from "@abinest/contracts";
import * as esbuild from "esbuild";
import { z } from "zod";

import { checkEngines } from "./engines.js";
import { PluginBuildError } from "./errors.js";
import { silentBundlerLogger, type BundlerLogger } from "./log.js";
import { buildPanelEntry, watchPanelEntry } from "./panel-build.js";

const execFileAsync = promisify(execFile);

// Bundled CommonJS code (Prisma runtime, pg) expects these globals, which ESM does not define.
const CJS_GLOBALS_BANNER = [
  'import { createRequire as __abinestCreateRequire } from "node:module";',
  'import { fileURLToPath as __abinestFileURLToPath } from "node:url";',
  'import { dirname as __abinestDirname } from "node:path";',
  "const require = __abinestCreateRequire(import.meta.url);",
  "const __filename = __abinestFileURLToPath(import.meta.url);",
  "const __dirname = __abinestDirname(__filename);",
].join("\n");

export { PluginBuildError };

export type PrismaCliRunner = (args: string[], cwd: string) => Promise<void>;

export async function runPrismaCli(args: string[], cwd: string): Promise<void> {
  try {
    await execFileAsync("prisma", args, { cwd });
  } catch (error) {
    const stderr = error instanceof Error && "stderr" in error ? String(error.stderr) : "";
    const stdout = error instanceof Error && "stdout" in error ? String(error.stdout) : "";
    const detail = [stderr.trim(), stdout.trim()].filter(Boolean).join("\n");
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(detail ? `${message}\n${detail}` : message, { cause: error });
  }
}

export async function createOnlyMigration(
  root: string,
  name: string,
  run: PrismaCliRunner = runPrismaCli,
): Promise<void> {
  await run(["migrate", "dev", "--create-only", "--name", name], root);
}

export async function buildPlugin(
  pluginRoot: string,
  log: BundlerLogger = silentBundlerLogger,
): Promise<void> {
  const { root, id, ui } = await preparePluginRoot(pluginRoot, log);
  await esbuild.build(esbuildOptions(root));
  log.info("built dist/index.js", { pluginId: id, out: "dist/index.js" });
  if (ui) {
    await buildPanelEntry(root);
    log.info("built dist/ui.js", { pluginId: id, out: "dist/ui.js" });
  }
}

export interface PluginWatcher {
  dispose(): Promise<void>;
}

export async function watchPlugin(
  pluginRoot: string,
  log: BundlerLogger = silentBundlerLogger,
): Promise<PluginWatcher> {
  const { root, id, ui } = await preparePluginRoot(pluginRoot, log);
  log.info("watching plugin", {
    pluginId: id,
    root,
    src: "src/index.ts",
    out: "dist/index.js",
  });

  let builds = 0;
  const context = await esbuild.context({
    ...esbuildOptions(root),
    plugins: [
      {
        name: "cli-watch-log",
        setup(build) {
          build.onEnd((result) => {
            builds += 1;
            if (result.errors.length > 0) {
              log.error("rebuild failed", {
                pluginId: id,
                errors: result.errors.map((error) => error.text),
              });
              return;
            }
            const message = builds === 1 ? "built dist/index.js" : "rebuilt dist/index.js";
            log.info(message, { pluginId: id, out: "dist/index.js" });
          });
        },
      },
    ],
  });
  await context.watch();
  if (!ui) {
    return context;
  }
  try {
    const panel = await watchPanelEntry(root, id, log);
    return {
      dispose: async () => {
        await Promise.all([context.dispose(), panel.close()]);
      },
    };
  } catch (error) {
    await context.dispose();
    throw error;
  }
}

export async function loadPluginManifest(
  pluginRoot: string,
): Promise<{ root: string; manifest: PluginManifest }> {
  const root = pluginRoot.replace(/\/$/, "");
  const raw = await readFile(join(root, "plugin.json"), "utf8");
  const result = pluginManifestSchema.safeParse(JSON.parse(raw) as unknown);
  if (!result.success) {
    throw new PluginBuildError(`plugin.json is invalid:\n${z.prettifyError(result.error)}`);
  }
  return { root, manifest: result.data };
}

async function preparePluginRoot(
  pluginRoot: string,
  log: BundlerLogger,
): Promise<{ root: string; id: string; ui: boolean }> {
  const { root, manifest } = await loadPluginManifest(pluginRoot);
  checkEngines(root, manifest, log);
  await mkdir(join(root, "dist"), { recursive: true });
  return { root, id: manifest.id, ui: manifest.ui === true };
}

function esbuildOptions(root: string): esbuild.BuildOptions {
  return {
    absWorkingDir: root,
    entryPoints: ["src/index.ts"],
    outfile: "dist/index.js",
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node22",
    logLevel: "silent",
    sourcemap: "linked",
    banner: { js: CJS_GLOBALS_BANNER },
  };
}
