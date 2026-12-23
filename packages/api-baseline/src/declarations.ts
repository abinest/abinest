import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

import ts from "typescript";

import { ApiBaselineError } from "./errors.js";
import { toImportPath, toPosix } from "./import-path.js";
import { moduleSpecifier } from "./module-specifier.js";
import { type PackageInfo, type WorkspaceDependency } from "./package-info.js";

/** Declaration files of a baseline, by path relative to its directory. */
export type DeclarationFiles = Map<string, string>;

export function collectDeclarations(info: PackageInfo): DeclarationFiles {
  const files: DeclarationFiles = new Map();
  addDeclarations(files, "types", dirname(info.typesEntry));
  for (const { name, typesEntry } of info.dependencies) {
    addDeclarations(files, `deps/${name}`, dirname(typesEntry));
  }
  const targets = specifierTargets(info.dependencies);
  for (const [path, text] of files) {
    files.set(path, rewriteSpecifiers(path, text, targets));
  }
  return files;
}

function addDeclarations(files: DeclarationFiles, prefix: string, dir: string): void {
  for (const entry of readdirSync(dir, { recursive: true, encoding: "utf8" })) {
    if (entry.endsWith(".d.ts")) {
      const text = readFileSync(join(dir, entry), "utf8");
      files.set(
        `${prefix}/${toPosix(entry)}`,
        text.replace(/^\/\/# sourceMappingURL=.*(?:\r?\n)?/gm, ""),
      );
    }
  }
}

function specifierTargets(dependencies: readonly WorkspaceDependency[]): Map<string, string> {
  const targets = new Map<string, string>();
  for (const { name, typesEntry, subpaths } of dependencies) {
    for (const [specifier, file] of [[name, typesEntry] as const, ...subpaths]) {
      const path = toPosix(relative(dirname(typesEntry), file));
      if (path.startsWith("../")) {
        throw new ApiBaselineError(`the types of "${specifier}" are outside the build directory`);
      }
      targets.set(specifier, `deps/${name}/${path}`);
    }
  }
  return targets;
}

/** Without the rewrite a baseline would resolve to the current dependency and hide its changes. */
function rewriteSpecifiers(
  path: string,
  text: string,
  targets: ReadonlyMap<string, string>,
): string {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const literals: ts.StringLiteral[] = [];
  const visit = (node: ts.Node): void => {
    const specifier = moduleSpecifier(node);
    if (specifier && targets.has(specifier.text)) {
      literals.push(specifier);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);

  return literals.reduceRight((result, literal) => {
    const specifier = toImportPath(dirname(path), targets.get(literal.text) ?? "");
    return (
      result.slice(0, literal.getStart(source)) +
      JSON.stringify(specifier) +
      result.slice(literal.getEnd())
    );
  }, text);
}
