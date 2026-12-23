import rsort from "semver/functions/rsort";
import ts from "typescript";

const LEADING_VERSION = /^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}(?=\s|$)/;

/** The version of the `@deprecated` tag, on an export specifier or on what it refers to. */
export function deprecatedSince(symbol: ts.Symbol, checker: ts.TypeChecker): string | undefined {
  const version = declaredVersion(symbol.declarations ?? []);
  if (version !== undefined || !(symbol.flags & ts.SymbolFlags.Alias)) {
    return version;
  }
  const target = checker.getImmediateAliasedSymbol(symbol);
  return target && deprecatedSince(target, checker);
}

/** The `@deprecated` tag in the text of JSDoc comments that TypeScript attaches to no node. */
export function commentTag(comments: string): ts.JSDocTag | undefined {
  const source = ts.createSourceFile(
    "comments.ts",
    `${comments}\ndeclare const member: unknown;`,
    ts.ScriptTarget.Latest,
    true,
  );
  const [statement] = source.statements;
  return statement && ts.getJSDocDeprecatedTag(statement);
}

/** The version that the text of a tag starts with. */
export function tagVersion(tag: ts.JSDocTag | undefined): string | undefined {
  return LEADING_VERSION.exec(ts.getTextOfJSDocComment(tag?.comment)?.trim() ?? "")?.[0];
}

/** An overload or a merged declaration without the tag is still supported. */
function declaredVersion(declarations: readonly ts.Declaration[]): string | undefined {
  const versions = declarations.map((declaration) =>
    tagVersion(ts.getJSDocDeprecatedTag(declaration)),
  );
  const tagged = versions.filter((version) => version !== undefined);
  return tagged.length === versions.length ? rsort(tagged)[0] : undefined;
}
