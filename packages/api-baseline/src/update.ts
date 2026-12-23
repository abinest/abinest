import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { collectDeclarations } from "./declarations.js";
import { ApiBaselineError } from "./errors.js";
import { readManifest, readPackageInfo } from "./package-info.js";

export const BASELINE_DIR = "api-baseline";

/** Replaces the baseline of the package in `dir` with the build found in `sourceDir`. */
export function updateBaseline(dir: string, sourceDir: string = dir): void {
  const info = readPackageInfo(sourceDir);
  if (sourceDir !== dir) {
    const { name } = readManifest(dir);
    if (info.name !== name) {
      throw new ApiBaselineError(`${sourceDir} holds ${info.name}, not ${name}`);
    }
  }
  const files = collectDeclarations(info);
  if (Object.keys(info.peerDependencies).length > 0) {
    files.set("peer-dependencies.json", toJson(info.peerDependencies));
  }
  files.set("accepted.json", toJson([]));

  const baselineDir = join(dir, BASELINE_DIR);
  rmSync(baselineDir, { recursive: true, force: true });
  for (const [path, text] of files) {
    const file = join(baselineDir, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
}

function toJson(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}
