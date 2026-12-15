#!/usr/bin/env node
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const input = JSON.parse(readFileSync(0, "utf8"));
const skill = input.tool_input?.skill;
const projectDir = process.env.CLAUDE_PROJECT_DIR ?? input.cwd ?? process.cwd();

if (typeof skill === "string") {
  const entry = { at: new Date().toISOString(), skill, session: input.session_id };
  appendFileSync(join(projectDir, ".claude/skill-usage.jsonl"), `${JSON.stringify(entry)}\n`);
}
