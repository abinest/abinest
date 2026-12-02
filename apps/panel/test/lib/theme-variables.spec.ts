import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { darkTheme, lightTheme } from "naive-ui";

import { toCssVariableName } from "../../src/stores/theme.store.ts";

const SRC = fileURLToPath(new URL("../../src/", import.meta.url));

// `.ts` is left out: canvas drawing has to use literal colors.
const lines = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .filter((file) => /\.(vue|css)$/.test(file))
  .flatMap((file) =>
    readFileSync(join(SRC, file), "utf8")
      .split("\n")
      .map((text, index) => ({ at: `${file}:${index + 1}`, text })),
  );

// Expand short hex before dropping whitespace, or `#000 18%` fuses into one longer token.
function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/#([\da-f])([\da-f])([\da-f])(?![\da-z])/g, "#$1$1$2$2$3$3")
    .replace(/\s+/g, "");
}

const commonEntries = [lightTheme, darkTheme].flatMap((theme) =>
  Object.entries(theme.common).filter(([key]) => key !== "name"),
);

describe("panel theme variables", () => {
  it("reads no component-private or removed theme source", () => {
    const found = lines
      .filter(({ text }) => /var\(\s*--n-|--primary-color-text|useThemeVars/.test(text))
      .map(({ at, text }) => `${at} ${text.trim()}`);

    assert.deepEqual(found, []);
  });

  it("copies no theme color", () => {
    const colors = new Set(
      commonEntries
        .map(([, value]) => String(value))
        .filter((value) => /^(#|rgba?\()/i.test(value))
        .map(normalize),
    );
    assert.ok(colors.size > 0);

    const found = lines.flatMap(({ at, text }) => {
      const line = normalize(text);
      return [...colors].filter((color) => line.includes(color)).map((color) => `${at} ${color}`);
    });

    assert.deepEqual(found, []);
  });

  it("reads only variables that exist", () => {
    const declared = new Set([
      ...commonEntries.map(([key]) => toCssVariableName(key)),
      ...lines.flatMap(({ text }) =>
        [...text.matchAll(/(?:^|[;{])\s*(--[\w-]+)\s*:/g)].map(([, name = ""]) => name),
      ),
    ]);

    const found = lines.flatMap(({ at, text }) =>
      [...text.matchAll(/var\(\s*(--[\w-]+)/g)]
        .filter(([, name = ""]) => !declared.has(name))
        .map(([, name]) => `${at} ${name}`),
    );

    assert.deepEqual(found, []);
  });
});
