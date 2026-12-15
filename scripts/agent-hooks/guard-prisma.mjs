#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { relative, resolve } from "node:path";

const BLOCKED_COMMANDS = [
  /\b(pnpm|npm|yarn|bun)\b[^;&|\n]*\sdb:(migrate|deploy|push|reset)\b/,
  /\bprisma\s+migrate\s+(dev|deploy|reset)\b/,
  /\bprisma\s+db\s+push\b/,
];

const PROTECTED_PATHS = ["apps/api/prisma/migrations/", "apps/api/src/generated/prisma/"];

const input = JSON.parse(readFileSync(0, "utf8"));
const toolInput = input.tool_input ?? {};
const projectDir = process.env.CLAUDE_PROJECT_DIR ?? input.cwd ?? process.cwd();

function block(reason) {
  process.stderr.write(`${reason}\nSee the prisma-conventions skill.\n`);
  process.exit(2);
}

if (typeof toolInput.command === "string") {
  const match = BLOCKED_COMMANDS.find((pattern) => pattern.test(toolInput.command));
  if (match) {
    block(
      "Blocked: agents never apply migrations or reset the database. Create migrations with `pnpm --filter @abinest/api db:create-migration -- --name <name>`.",
    );
  }
}

const filePath = toolInput.file_path ?? toolInput.notebook_path;
if (typeof filePath === "string") {
  const path = relative(projectDir, resolve(projectDir, filePath));
  if (PROTECTED_PATHS.some((prefix) => path.startsWith(prefix))) {
    block(
      `Blocked: ${path} is generated. Change schema.prisma and run the create-only migration script or db:generate instead.`,
    );
  }
}
