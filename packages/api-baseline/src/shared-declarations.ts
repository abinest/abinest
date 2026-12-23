import { dirname, join, relative } from "node:path";

import ts from "typescript";

import { toImportPath } from "./import-path.js";

type ShareableStatement = ts.TypeAliasDeclaration | ts.VariableStatement;

interface TextEdit {
  start: number;
  end: number;
  text: string;
}

const printer = ts.createPrinter({ removeComments: true });

/**
 * TypeScript never relates two copies of a `unique symbol` or of an unresolved conditional type,
 * even when they are identical. Returns file texts in which the baseline imports such unchanged
 * declarations from the current build.
 */
export function shareUnchangedDeclarations(
  program: ts.Program,
  baselineDir: string,
  currentDir: string,
): Map<string, string> {
  const checker = program.getTypeChecker();
  const texts = new Map<string, string>();
  for (const baseline of program.getSourceFiles()) {
    const path = relative(baselineDir, baseline.fileName);
    const current = path.startsWith("..")
      ? undefined
      : program.getSourceFile(join(currentDir, path));
    if (!current) {
      continue;
    }

    const candidates = shareableStatements(current, checker);
    const baselineEdits: TextEdit[] = [];
    const currentEdits: TextEdit[] = [];
    for (const [name, statement] of shareableStatements(baseline, checker)) {
      const counterpart = candidates.get(name);
      if (!counterpart || normalizedText(statement) !== normalizedText(counterpart)) {
        continue;
      }
      const specifier = toImportPath(dirname(baseline.fileName), current.fileName);
      const reexport = isExported(statement) ? ` export { ${name} };` : "";
      baselineEdits.push({
        start: statement.getStart(),
        end: statement.getEnd(),
        text: `import { ${name} } from "${specifier}";${reexport}`,
      });
      if (!isExported(counterpart)) {
        const start = counterpart.getStart();
        currentEdits.push({ start, end: start, text: "export " });
      }
    }
    if (baselineEdits.length > 0) {
      texts.set(baseline.fileName, applyEdits(baseline.text, baselineEdits));
      texts.set(current.fileName, applyEdits(current.text, currentEdits));
    }
  }
  return texts;
}

function shareableStatements(
  source: ts.SourceFile,
  checker: ts.TypeChecker,
): Map<string, ShareableStatement> {
  const statements = new Map<string, ShareableStatement>();
  for (const statement of source.statements) {
    const name = shareableName(statement);
    if (name !== undefined && isSelfContained(statement, checker)) {
      // shareableName only names the two statement kinds of ShareableStatement.
      statements.set(name, statement as ShareableStatement);
    }
  }
  return statements;
}

function shareableName(statement: ts.Statement): string | undefined {
  if (ts.isTypeAliasDeclaration(statement)) {
    return statement.typeParameters ? statement.name.text : undefined;
  }
  if (!ts.isVariableStatement(statement)) {
    return undefined;
  }
  const [declaration, ...others] = statement.declarationList.declarations;
  const isUniqueSymbol =
    declaration?.type &&
    ts.isTypeOperatorNode(declaration.type) &&
    declaration.type.operator === ts.SyntaxKind.UniqueKeyword;
  return isUniqueSymbol && others.length === 0 && ts.isIdentifier(declaration.name)
    ? declaration.name.text
    : undefined;
}

/** Refers only to itself, its own type parameters and global types. */
function isSelfContained(statement: ts.Statement, checker: ts.TypeChecker): boolean {
  const isAllowed = (declaration: ts.Declaration): boolean => {
    const source = declaration.getSourceFile();
    return source === statement.getSourceFile()
      ? declaration.pos >= statement.pos && declaration.end <= statement.end
      : !ts.isExternalModule(source);
  };
  const visit = (node: ts.Node): boolean => {
    if (ts.isImportTypeNode(node)) {
      return false;
    }
    if (ts.isIdentifier(node)) {
      return checker.getSymbolAtLocation(node)?.declarations?.every(isAllowed) ?? true;
    }
    return ts.forEachChild(node, (child) => !visit(child)) !== true;
  };
  return visit(statement);
}

function isExported(statement: ShareableStatement): boolean {
  return statement.modifiers?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword) ?? false;
}

function normalizedText(statement: ShareableStatement): string {
  return printer
    .printNode(ts.EmitHint.Unspecified, statement, statement.getSourceFile())
    .replace(/^export /, "");
}

function applyEdits(text: string, edits: readonly TextEdit[]): string {
  return [...edits]
    .sort((a, b) => b.start - a.start)
    .reduce(
      (result, edit) => result.slice(0, edit.start) + edit.text + result.slice(edit.end),
      text,
    );
}
