import { readFile, mkdir } from "node:fs/promises";
import { basename, join } from "node:path";

import { pluginManifestSchema } from "@app/plugin-sdk-server";
import * as esbuild from "esbuild";

import { silentBundlerLogger, type BundlerLogger } from "./log.js";

export class PluginBuildError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PluginBuildError";
  }
}

export async function buildPlugin(
  pluginRoot: string,
  log: BundlerLogger = silentBundlerLogger,
): Promise<void> {
  const { root, id } = await preparePluginRoot(pluginRoot);
  await esbuild.build(esbuildOptions(root));
  log.info("built dist/index.js", { pluginId: id, out: "dist/index.js" });
}

export async function watchPlugin(
  pluginRoot: string,
  log: BundlerLogger = silentBundlerLogger,
): Promise<esbuild.BuildContext> {
  const { root, id } = await preparePluginRoot(pluginRoot);
  log.info("watching plugin", {
    pluginId: id,
    root,
    src: "src/index.ts",
    out: "dist/index.js",
    external: "@app/plugin-sdk-server",
  });

  let builds = 0;
  const context = await esbuild.context({
    ...esbuildOptions(root),
    plugins: [
      {
        name: "plugin-bundler-watch-log",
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
  return context;
}

async function preparePluginRoot(pluginRoot: string): Promise<{ root: string; id: string }> {
  const root = pluginRoot.replace(/\/$/, "");
  const folder = basename(root);
  const raw = await readFile(join(root, "plugin.json"), "utf8");
  const manifest = pluginManifestSchema.parse(JSON.parse(raw) as unknown);

  if (manifest.id !== folder) {
    throw new PluginBuildError(
      `plugin.json id "${manifest.id}" must match folder name "${folder}"`,
    );
  }

  await mkdir(join(root, "dist"), { recursive: true });
  return { root, id: manifest.id };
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
    external: ["@app/plugin-sdk-server"],
  };
}
