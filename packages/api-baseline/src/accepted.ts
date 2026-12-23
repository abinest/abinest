import { existsSync, readFileSync } from "node:fs";

import { z } from "zod";

import { ApiBaselineError } from "./errors.js";

const AcceptedSchema = z.array(
  z.strictObject({ export: z.string(), reason: z.string().trim().default("") }),
);

/** The export names listed in `accepted.json`. */
export function readAccepted(file: string, exportNames: ReadonlySet<string>): Set<string> {
  if (!existsSync(file)) {
    throw new ApiBaselineError(`${file} does not exist`);
  }
  const parsed = AcceptedSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
  if (!parsed.success) {
    throw new ApiBaselineError(`${file} is invalid:\n${z.prettifyError(parsed.error)}`);
  }

  const accepted = new Set<string>();
  const problems: string[] = [];
  for (const { export: name, reason } of parsed.data) {
    if (reason === "") {
      problems.push(`"${name}" has no reason`);
    }
    if (accepted.has(name)) {
      problems.push(`"${name}" is listed more than once`);
    }
    if (!exportNames.has(name)) {
      problems.push(`"${name}" is not an export of the baseline`);
    }
    accepted.add(name);
  }
  if (problems.length > 0) {
    throw new ApiBaselineError(
      [`${file} is invalid:`, ...problems.map((problem) => `  - ${problem}`)].join("\n"),
    );
  }
  return accepted;
}
