import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import ts from "typescript";

import { assertExport, moduleExports, type Assertion } from "./assertions.js";
import { findInvalidTags, type InvalidTag } from "./deprecation-tags.js";
import { dropDeclarations } from "./drop-declarations.js";
import { ApiBaselineError } from "./errors.js";
import { toImportPath } from "./import-path.js";
import { moduleSpecifier } from "./module-specifier.js";
import { findRemovals, type Removal } from "./removals.js";
import { shareUnchangedDeclarations } from "./shared-declarations.js";

export const CHECK_DIR = ".api-check";

export interface Comparison {
  exportNames: ReadonlySet<string>;
  removals: readonly Removal[];
  /** The compiler's reasons for other differences, by export name. */
  changes: ReadonlyMap<string, readonly string[]>;
  invalidTags: readonly InvalidTag[];
}

export interface ComparedPaths {
  /** Directory of the package. */
  dir: string;
  baselineEntry: string;
  currentEntry: string;
  /** Directories with the declarations of the package's workspace dependencies. */
  dependencyDirs: readonly string[];
}

export function compareDeclarations({
  dir,
  baselineEntry,
  currentEntry,
  dependencyDirs,
}: ComparedPaths): Comparison {
  const options = readCompilerOptions(dir);
  const baselineDir = dirname(baselineEntry);
  const currentDir = dirname(currentEntry);

  const original = ts.createProgram([baselineEntry, currentEntry], options);
  requireResolvedImports(original, [baselineDir, currentDir]);
  const removals = findRemovals(original, baselineEntry, currentEntry);
  const program = withoutRemovals(original, removals, dirname(baselineDir));

  const checker = program.getTypeChecker();
  const baseline = moduleExports(program, baselineEntry);
  const current = moduleExports(program, currentEntry);
  const changes = new Map<string, string[]>();
  const assertions = [...baseline]
    .filter(([name]) => current.has(name))
    .flatMap(([name, symbol]) => assertExport(name, symbol, baseline, checker));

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
    const missing = missingMembers(assertion, baseline, current, checker);
    if (missing.length > 0) {
      removals.push(...missing);
      continue;
    }
    const reasons = changes.get(assertion.exportName) ?? [];
    const reason = shortenPaths(message, baselineDir, currentDir);
    changes.set(assertion.exportName, [
      ...reasons,
      assertion.note ? `${assertion.note} ${reason}` : reason,
    ]);
  }
  return {
    exportNames: new Set(baseline.keys()),
    removals,
    changes,
    invalidTags: findInvalidTags(original, dir, [currentDir, ...dependencyDirs]),
  };
}

/** Leaves only differences that are not removals for the assertions to find. */
function withoutRemovals(
  program: ts.Program,
  removals: readonly Removal[],
  baselineRoot: string,
): ts.Program {
  const texts = dropDeclarations(
    removals.flatMap(({ declarations }) => declarations),
    baselineRoot,
  );
  if (texts.size === 0) {
    return program;
  }
  const options = program.getCompilerOptions();
  return ts.createProgram(
    program.getRootFileNames(),
    options,
    overlayHost(options, program, texts),
  );
}

/** Members that nothing could mark as deprecated, because their union is derived. */
function missingMembers(
  { exportName, members }: Assertion,
  baseline: ReadonlyMap<string, ts.Symbol>,
  current: ReadonlyMap<string, ts.Symbol>,
  checker: ts.TypeChecker,
): Removal[] {
  const [before, after] = [baseline, current].map((exports) => {
    const symbol = exports.get(exportName);
    return symbol && members?.(symbol);
  });
  if (!before) {
    return [];
  }
  return (before.isUnion() ? before.types : [before])
    .filter((member) => !after || !checker.isTypeAssignableTo(member, after))
    .map((member) => ({
      exportName,
      path: `${exportName} ${checker.typeToString(member)}`,
      declarations: [],
      deprecatedSince: undefined,
    }));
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
