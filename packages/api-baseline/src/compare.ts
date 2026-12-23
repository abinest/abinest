import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import ts from "typescript";

import { assertExport, moduleExports, type Assertion } from "./assertions.js";
import { ApiBaselineError } from "./errors.js";
import { toImportPath } from "./import-path.js";
import { moduleSpecifier } from "./module-specifier.js";
import { shareUnchangedDeclarations } from "./shared-declarations.js";

export const CHECK_DIR = ".api-check";

export interface Comparison {
  exportNames: ReadonlySet<string>;
  /** Reasons by export name; an export without a failure is absent. */
  failures: ReadonlyMap<string, readonly string[]>;
}

export interface ComparedPaths {
  /** Directory of the package. */
  dir: string;
  baselineEntry: string;
  currentEntry: string;
}

export function compareDeclarations({
  dir,
  baselineEntry,
  currentEntry,
}: ComparedPaths): Comparison {
  const options = readCompilerOptions(dir);
  const baselineDir = dirname(baselineEntry);
  const currentDir = dirname(currentEntry);

  const program = ts.createProgram([baselineEntry, currentEntry], options);
  requireResolvedImports(program, [baselineDir, currentDir]);

  const baseline = moduleExports(program, baselineEntry);
  const current = moduleExports(program, currentEntry);
  const failures = new Map<string, string[]>();
  const assertions: Assertion[] = [];
  for (const [name, symbol] of baseline) {
    if (current.has(name)) {
      assertions.push(...assertExport(name, symbol, baseline, program.getTypeChecker()));
    } else {
      failures.set(name, ["export removed"]);
    }
  }

  const checkFile = join(dir, CHECK_DIR, "check.ts");
  const lines = [
    `import type * as Cur from "${toImportPath(dirname(checkFile), currentEntry)}";`,
    `import type * as Base from "${toImportPath(dirname(checkFile), baselineEntry)}";`,
    "type Assert<Current extends Baseline, Baseline> = true;",
  ];
  const firstAssertion = lines.length;
  lines.push(...assertions.map(({ code }, index) => `export type Check${index}${code};`));
  mkdirSync(dirname(checkFile), { recursive: true });
  writeFileSync(checkFile, `${lines.join("\n")}\n`);

  const shared = shareUnchangedDeclarations(program, baselineDir, currentDir);
  const checkProgram = ts.createProgram(
    [checkFile],
    options,
    overlayHost(options, program, shared),
  );
  for (const diagnostic of ts.getPreEmitDiagnostics(checkProgram)) {
    const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n");
    const assertion =
      diagnostic.file?.fileName === checkFile && diagnostic.start !== undefined
        ? assertions[
            diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start).line - firstAssertion
          ]
        : undefined;
    if (!assertion) {
      throw new ApiBaselineError(`cannot compile the check: ${message}`);
    }
    const reasons = failures.get(assertion.exportName) ?? [];
    const reason = shortenPaths(message, baselineDir, currentDir);
    failures.set(assertion.exportName, [
      ...reasons,
      assertion.note ? `${assertion.note} ${reason}` : reason,
    ]);
  }
  return { exportNames: new Set(baseline.keys()), failures };
}

function readCompilerOptions(dir: string): ts.CompilerOptions {
  const fail = (diagnostic: ts.Diagnostic): never => {
    throw new ApiBaselineError(ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"));
  };
  const parsed = ts.getParsedCommandLineOfConfigFile(
    join(dir, "tsconfig.json"),
    {
      noEmit: true,
      skipLibCheck: true,
      noErrorTruncation: true,
      composite: false,
      incremental: false,
      declaration: false,
      declarationMap: false,
      rootDir: undefined,
    },
    { ...ts.sys, onUnRecoverableConfigFileDiagnostic: fail },
  );
  parsed?.errors.forEach(fail);
  const options = parsed?.options ?? {};
  if (!(options.strictFunctionTypes ?? options.strict)) {
    throw new ApiBaselineError(
      `${dir} compiles without strictFunctionTypes, so new required fields in input types would pass`,
    );
  }
  return options;
}

/** An unresolved import turns its types into `any`, which would pass every assertion. */
function requireResolvedImports(program: ts.Program, dirs: readonly string[]): void {
  const checker = program.getTypeChecker();
  for (const source of program.getSourceFiles()) {
    if (!dirs.some((dir) => source.fileName.startsWith(`${dir}/`))) {
      continue;
    }
    const visit = (node: ts.Node): void => {
      const specifier = moduleSpecifier(node);
      if (specifier && !checker.getSymbolAtLocation(specifier)) {
        throw new ApiBaselineError(`cannot resolve ${specifier.getText()} from ${source.fileName}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
}

function overlayHost(
  options: ts.CompilerOptions,
  program: ts.Program,
  texts: ReadonlyMap<string, string>,
): ts.CompilerHost {
  const host = ts.createCompilerHost(options);
  const { getSourceFile } = host;
  return {
    ...host,
    getSourceFile: (fileName, languageVersionOrOptions, ...rest) => {
      const text = texts.get(fileName);
      return text === undefined
        ? (program.getSourceFile(fileName) ??
            getSourceFile(fileName, languageVersionOrOptions, ...rest))
        : ts.createSourceFile(fileName, text, languageVersionOrOptions);
    },
  };
}

function shortenPaths(message: string, baselineDir: string, currentDir: string): string {
  const importType = /import\("([^"]+)"(?:, \{ with: \{ [^}]* \} \})?\)\./g;
  return message.replace(importType, (match, path: string) => {
    // The baseline also holds the copied dependencies, next to its types directory.
    if (path.startsWith(`${dirname(baselineDir)}/`)) {
      return "baseline.";
    }
    return path.startsWith(`${currentDir}/`) ? "current." : match;
  });
}
