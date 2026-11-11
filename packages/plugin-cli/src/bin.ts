#!/usr/bin/env node
import { buildPlugin, PluginBuildError } from "./build.js";

async function main(): Promise<void> {
  const command = process.argv[2];
  if (command !== "build") {
    process.stderr.write("usage: plugin-cli build\n");
    process.exitCode = 1;
    return;
  }

  try {
    await buildPlugin(process.cwd());
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
    if (!(error instanceof PluginBuildError) && error instanceof Error && error.stack) {
      process.stderr.write(`${error.stack}\n`);
    }
  }
}

void main();
