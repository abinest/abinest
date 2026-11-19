import { spawn } from "node:child_process";

import { type CreateIo } from "./create.js";
import { fetchTemplateFromGitHub, tokenFromEnv } from "./template-fetch.js";
import { createClackUi } from "./ui.js";

export function createRealIo(stderr: CreateIo["stderr"]): CreateIo {
  return {
    ui: createClackUi(),
    isTTY: process.stdin.isTTY && process.stdout.isTTY,
    fetchTemplate: (ref, destDir) =>
      fetchTemplateFromGitHub(ref, destDir, { token: tokenFromEnv(process.env) }),
    spawn: (command, args, cwd) =>
      new Promise<number>((resolve, reject) => {
        const child = spawn(command, args, {
          cwd,
          stdio: "inherit",
          shell: process.platform === "win32",
        });
        child.once("error", reject);
        child.once("close", (code) => {
          resolve(code ?? 1);
        });
      }),
    stderr,
  };
}
