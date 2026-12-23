import { join } from "node:path";
import { type TestContext } from "node:test";

import { checkBaseline } from "../src/check.js";
import { compareDeclarations } from "../src/compare.js";

import { tempDir, writeFixture, type FixtureFiles } from "./fixture-package.js";

/** Declaration files by path; a string stands for `index.d.ts`. */
type Declarations = string | Record<string, string>;

export interface FixtureSdk {
  baseline: Declarations;
  current: Declarations;
  manifest?: object;
  compilerOptions?: object;
  files?: FixtureFiles;
}

const COMPILER_OPTIONS = {
  target: "ES2022",
  module: "NodeNext",
  moduleResolution: "NodeNext",
  strict: true,
  declaration: true,
  rootDir: ".",
  types: [],
};

export function writeSdk(t: TestContext, sdk: FixtureSdk): string {
  return writeFixture(tempDir(t), {
    "package.json": { name: "@x/sdk", types: "./dist/index.d.ts", ...sdk.manifest },
    "tsconfig.json": {
      compilerOptions: { ...COMPILER_OPTIONS, ...sdk.compilerOptions },
      include: ["src"],
    },
    "src/index.ts": "export {};\n",
    "node_modules/ui/package.json": { name: "ui", types: "./index.d.ts" },
    "node_modules/ui/index.d.ts":
      "export interface Component { render: () => string }\nexport interface Ref<T> { value: T }\n",
    "api-baseline/accepted.json": [],
    ...withPrefix("api-baseline/types", sdk.baseline),
    ...withPrefix("dist", sdk.current),
    ...sdk.files,
  });
}

/** Names of the exports that fail. */
export function failingExports(
  t: TestContext,
  baseline: Declarations,
  current: Declarations,
): string[] {
  const dir = writeSdk(t, { baseline, current });
  const { failures } = compareDeclarations({
    dir,
    baselineEntry: join(dir, "api-baseline/types/index.d.ts"),
    currentEntry: join(dir, "dist/index.d.ts"),
  });
  return [...failures.keys()].sort();
}

export function check(t: TestContext, sdk: FixtureSdk): string | null {
  return checkBaseline(writeSdk(t, sdk));
}

function withPrefix(prefix: string, declarations: Declarations): Record<string, string> {
  const files = typeof declarations === "string" ? { "index.d.ts": declarations } : declarations;
  return Object.fromEntries(
    Object.entries(files).map(([path, text]) => [`${prefix}/${path}`, text]),
  );
}
