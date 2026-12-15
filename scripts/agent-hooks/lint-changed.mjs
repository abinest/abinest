#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const ESLINT_EXTENSIONS = /\.(ts|tsx|mts|cts|js|mjs|cjs|vue)$/;
const SKIPPED_PATHS = [/\/generated\//, /\/prisma\/migrations\//, /\/dist\//, /\/node_modules\//];

const input = JSON.parse(readFileSync(0, "utf8"));
const projectDir = process.env.CLAUDE_PROJECT_DIR ?? input.cwd ?? process.cwd();
const filePath = input.tool_input?.file_path;

if (typeof filePath !== "string") process.exit(0);

const path = relative(projectDir, resolve(projectDir, filePath));
if (
  path.startsWith("..") ||
  !existsSync(join(projectDir, path)) ||
  SKIPPED_PATHS.some((pattern) => pattern.test(`/${path}`))
) {
  process.exit(0);
}

function run(bin, args, cwd) {
  return spawnSync(bin, args, { cwd, encoding: "utf8" });
}

const prettier = join(projectDir, "node_modules/.bin/prettier");
if (existsSync(prettier)) {
  run(prettier, ["--write", "--ignore-unknown", path], projectDir);
}

const workspace = /^(apps|packages)\/[^/]+/.exec(path)?.[0];
const eslint = workspace && join(projectDir, workspace, "node_modules/.bin/eslint");
if (!ESLINT_EXTENSIONS.test(path) || !eslint || !existsSync(eslint)) process.exit(0);

const result = run(
  eslint,
  ["--fix", "--quiet", relative(workspace, path)],
  join(projectDir, workspace),
);
if (result.status === 1) {
  process.stderr.write(`ESLint errors remain in ${path} after --fix:\n${result.stdout}`);
  process.exit(2);
}
