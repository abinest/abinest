import { resolve } from "node:path";
import { parseArgs } from "node:util";

import { PLUGIN_MIN_SUPPORTED_VERSION } from "@abinest/contracts/plugin-engines";

import { checkBaseline } from "./check.js";
import { ApiBaselineError } from "./errors.js";
import { updateBaseline } from "./update.js";

export const API_BASELINE_USAGE =
  "usage: abinest-api-baseline update [--from <package dir>]\n" +
  "       abinest-api-baseline check\n";

export function runApiBaseline(
  args: readonly string[],
  cwd: string,
  stderr: { write(chunk: string): void },
): number {
  const parsed = parseCommand(args);
  const isUsable =
    parsed?.command === "update" || (parsed?.command === "check" && parsed.from === undefined);
  if (!isUsable) {
    stderr.write(API_BASELINE_USAGE);
    return 1;
  }

  try {
    if (parsed.command === "update") {
      updateBaseline(cwd, resolve(cwd, parsed.from ?? "."));
      return 0;
    }
    const report = checkBaseline({
      dir: cwd,
      minSupportedVersion: PLUGIN_MIN_SUPPORTED_VERSION,
    });
    stderr.write(report ?? "");
    return report === null ? 0 : 1;
  } catch (error) {
    if (!(error instanceof ApiBaselineError)) {
      throw error;
    }
    stderr.write(`${error.message}\n`);
    return 1;
  }
}

function parseCommand(
  args: readonly string[],
): { command: string | undefined; from: string | undefined } | null {
  try {
    const { values, positionals } = parseArgs({
      args: [...args],
      options: { from: { type: "string" } },
      allowPositionals: true,
    });
    return positionals.length === 1 ? { command: positionals[0], from: values.from } : null;
  } catch {
    return null;
  }
}
