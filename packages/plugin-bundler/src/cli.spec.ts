import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ABITRACK_USAGE, runAbitrack } from "./cli.js";

describe("runAbitrack", () => {
  it("prints usage for an unknown command", async () => {
    let written = "";
    const code = await runAbitrack("publish", "/tmp", {
      write(chunk: string) {
        written += chunk;
      },
    });
    assert.equal(code, 1);
    assert.equal(written, ABITRACK_USAGE);
  });

  it("prints usage when the command is missing", async () => {
    let written = "";
    const code = await runAbitrack(undefined, "/tmp", {
      write(chunk: string) {
        written += chunk;
      },
    });
    assert.equal(code, 1);
    assert.equal(written, ABITRACK_USAGE);
  });
});
