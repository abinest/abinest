import ts from "typescript";

export function moduleSpecifier(node: ts.Node): ts.StringLiteral | undefined {
  const specifier = specifierNode(node);
  return specifier && ts.isStringLiteral(specifier) ? specifier : undefined;
}

function specifierNode(node: ts.Node): ts.Node | undefined {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
    return node.moduleSpecifier;
  }
  if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
    return node.argument.literal;
  }
  return undefined;
}
