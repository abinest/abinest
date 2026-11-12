#!/usr/bin/env node
import { runAbitrack } from "./cli.js";

void runAbitrack(
  process.argv[2],
  process.cwd(),
  process.stderr,
  undefined,
  process.argv.slice(3),
).then((code) => {
  if (code !== 0) {
    process.exitCode = code;
  }
});
