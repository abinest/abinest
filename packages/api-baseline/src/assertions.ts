import ts from "typescript";

import { ApiBaselineError } from "./errors.js";

export interface Assertion {
  exportName: string;
  code: string;
  /** What a failure means, when the compiler's message does not say it. */
  note?: string;
}

export function moduleExports(program: ts.Program, entry: string): Map<string, ts.Symbol> {
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(entry);
  const moduleSymbol = source && checker.getSymbolAtLocation(source);
  if (!moduleSymbol) {
    throw new ApiBaselineError(`${entry} is not a module`);
  }
  return new Map(
    checker
      .getExportsOfModule(moduleSymbol)
      .map((symbol) => [symbol.name, resolveAlias(symbol, checker)]),
  );
}

/** Assertions over `Cur` and `Base`, the current and the baseline module. */
export function assertExport(
  name: string,
  symbol: ts.Symbol,
  baseline: ReadonlyMap<string, ts.Symbol>,
  checker: ts.TypeChecker,
): Assertion[] {
  if (symbol.flags & ts.SymbolFlags.Module) {
    throw new ApiBaselineError(`${name} is a namespace export, which is not supported`);
  }
  const assertions: Assertion[] = [];
  if (symbol.flags & ts.SymbolFlags.Value) {
    assertions.push({ exportName: name, code: valueAssertion(name, symbol, checker) });
  }
  if (symbol.flags & ts.SymbolFlags.Type) {
    assertions.push(...typeAssertions(name, symbol, baseline, checker));
  }
  return assertions;
}

function valueAssertion(name: string, symbol: ts.Symbol, checker: ts.TypeChecker): string {
  const type = checker.getTypeOfSymbol(symbol);
  return isLiteralTuple(type, checker)
    ? `= Assert<(typeof Base.${name})[number], (typeof Cur.${name})[number]>`
    : `= Assert<typeof Cur.${name}, typeof Base.${name}>`;
}

function typeAssertions(
  name: string,
  symbol: ts.Symbol,
  baseline: ReadonlyMap<string, ts.Symbol>,
  checker: ts.TypeChecker,
): Assertion[] {
  const type = checker.getDeclaredTypeOfSymbol(symbol);
  if (isLiteralUnion(type)) {
    return [{ exportName: name, code: `= Assert<Base.${name}, Cur.${name}>` }];
  }

  const parameters = typeParameters(symbol);
  const names = parameters.map((parameter) => parameter.name.text);
  const declared = parameters.map((parameter) => {
    const constraint = parameter.constraint;
    return constraint
      ? `${parameter.name.text} extends ${constraintText(name, constraint, baseline, checker)}`
      : parameter.name.text;
  });
  const parameterList = names.length > 0 ? `<${declared.join(", ")}>` : "";
  const argumentList = names.length > 0 ? `<${names.join(", ")}>` : "";
  const current = `Cur.${name}${argumentList}`;
  const base = `Base.${name}${argumentList}`;

  const assertions: Assertion[] = [
    { exportName: name, code: `${parameterList} = Assert<${current}, ${base}>` },
  ];
  if (type.flags & (ts.TypeFlags.Object | ts.TypeFlags.Intersection)) {
    // Assignability accepts a removed optional field.
    assertions.push({
      exportName: name,
      code: `${parameterList} = Assert<keyof ${base}, keyof ${current}>`,
      note: "field removed:",
    });
  }
  return assertions;
}

function typeParameters(symbol: ts.Symbol): readonly ts.TypeParameterDeclaration[] {
  for (const declaration of symbol.declarations ?? []) {
    if (
      (ts.isInterfaceDeclaration(declaration) ||
        ts.isTypeAliasDeclaration(declaration) ||
        ts.isClassDeclaration(declaration)) &&
      declaration.typeParameters
    ) {
      return declaration.typeParameters;
    }
  }
  return [];
}

/** The source text of a constraint, with its names made valid in the generated file. */
function constraintText(
  exportName: string,
  constraint: ts.TypeNode,
  baseline: ReadonlyMap<string, ts.Symbol>,
  checker: ts.TypeChecker,
): string {
  const start = constraint.getStart();
  const edits: { start: number; end: number; text: string }[] = [];
  const visit = (node: ts.Node): void => {
    const root = referenceRoot(node);
    if (root) {
      const text = qualifiedName(root, constraint, baseline, checker);
      if (text === undefined) {
        throw new ApiBaselineError(
          `cannot compare ${exportName}: its type parameter constraint uses ${root.text}, ` +
            "which the package does not export",
        );
      }
      edits.push({ start: root.getStart() - start, end: root.getEnd() - start, text });
    }
    ts.forEachChild(node, visit);
  };
  visit(constraint);
  const text = edits.reduceRight(
    (result, edit) => result.slice(0, edit.start) + edit.text + result.slice(edit.end),
    constraint.getText(),
  );
  // Diagnostics map to exports by line, so an assertion must stay on one.
  return text.replace(/\s*\n\s*/g, " ");
}

function referenceRoot(node: ts.Node): ts.Identifier | undefined {
  let name: ts.EntityName | undefined;
  if (ts.isTypeReferenceNode(node)) {
    name = node.typeName;
  } else if (ts.isTypeQueryNode(node) && !ts.isImportTypeNode(node.exprName)) {
    name = node.exprName;
  }
  while (name && ts.isQualifiedName(name)) {
    name = name.left;
  }
  return name;
}

function qualifiedName(
  identifier: ts.Identifier,
  constraint: ts.TypeNode,
  baseline: ReadonlyMap<string, ts.Symbol>,
  checker: ts.TypeChecker,
): string | undefined {
  const symbol = checker.getSymbolAtLocation(identifier);
  if (!symbol) {
    return undefined;
  }
  const target = resolveAlias(symbol, checker);
  for (const [name, exported] of baseline) {
    if (exported === target) {
      return `Base.${name}`;
    }
  }

  const declaration = symbol.declarations?.[0];
  if (!declaration) {
    return undefined;
  }
  const owner = constraint.parent.parent;
  const isTypeParameter =
    ts.isTypeParameterDeclaration(declaration) &&
    ts.findAncestor(declaration, (node) => node === owner) !== undefined;
  if (isTypeParameter || !ts.isExternalModule(declaration.getSourceFile())) {
    return identifier.text;
  }
  return importedName(declaration);
}

function importedName(declaration: ts.Declaration): string | undefined {
  const statement = ts.findAncestor(declaration, ts.isImportDeclaration);
  if (!statement || !ts.isStringLiteral(statement.moduleSpecifier)) {
    return undefined;
  }
  const specifier = statement.moduleSpecifier.text;
  if (specifier.startsWith(".")) {
    return undefined;
  }
  const module = `import(${JSON.stringify(specifier)})`;
  if (ts.isNamespaceImport(declaration)) {
    return module;
  }
  if (ts.isImportSpecifier(declaration)) {
    return `${module}.${(declaration.propertyName ?? declaration.name).text}`;
  }
  return `${module}.default`;
}

function isLiteralUnion(type: ts.Type): boolean {
  const members = type.isUnion() ? type.types : [type];
  return members.every(({ flags }) => (flags & ts.TypeFlags.Literal) !== 0);
}

function isLiteralTuple(type: ts.Type, checker: ts.TypeChecker): boolean {
  return (
    checker.isTupleType(type) &&
    // isTupleType guarantees a reference to a tuple target.
    checker.getTypeArguments(type as ts.TypeReference).every(isLiteralUnion)
  );
}

function resolveAlias(symbol: ts.Symbol, checker: ts.TypeChecker): ts.Symbol {
  return symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
}
