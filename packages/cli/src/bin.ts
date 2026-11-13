#!/usr/bin/env node
import { runAbinest } from "./cli.js";

void runAbinest(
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
