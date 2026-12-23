import { existsSync, readFileSync } from "node:fs";

import { z } from "zod";

import { ApiBaselineError } from "./errors.js";

type PeerDependencies = Readonly<Record<string, string>>;

export function readRecordedPeers(file: string): PeerDependencies {
  if (!existsSync(file)) {
    return {};
  }
  const parsed = z.record(z.string(), z.string()).safeParse(JSON.parse(readFileSync(file, "utf8")));
  if (!parsed.success) {
    throw new ApiBaselineError(`${file} is invalid:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

export function peerDifferences(recorded: PeerDependencies, current: PeerDependencies): string[] {
  const names = [...new Set([...Object.keys(recorded), ...Object.keys(current)])].sort();
  return names.flatMap((name) => {
    const before = recorded[name];
    const after = current[name];
    if (before === after) {
      return [];
    }
    if (before === undefined) {
      return [`${name}: added as "${after}"`];
    }
    return [after === undefined ? `${name}: removed` : `${name}: "${before}" is now "${after}"`];
  });
}
