import { dirname } from "node:path";

import ts from "typescript";

import { exportSymbols, resolveAlias } from "./assertions.js";
import { deprecatedSince } from "./deprecation.js";
import { writtenMembers } from "./union-members.js";

export interface Removal {
  exportName: string;
  /** Starts with the export name, such as `AppCtx.embeds.create(input).ref`. */
  path: string;
  /** Where the baseline declares the item; empty when nothing can carry its tag. */
  declarations: readonly ts.Node[];
  deprecatedSince: string | undefined;
}

/** An alias of another generic type keeps that type's symbol, so exports are found by type too. */
type ExportNames = ReadonlyMap<ts.Symbol | ts.Type, readonly string[]>;

interface ExportReference {
  names: readonly string[];
  typeArguments: readonly ts.Type[];
}

interface Walk {
  checker: ts.TypeChecker;
  /** Holds the baseline's declarations, including the copied dependencies. */
  baselineRoot: string;
  baselineExports: ExportNames;
  currentExports: ExportNames;
  visited: Map<ts.Type, (readonly ts.Type[])[]>;
  report: (removal: Omit<Removal, "exportName">) => void;
}

/** What the baseline declares and the current types no longer have. */
export function findRemovals(
  program: ts.Program,
  baselineEntry: string,
  currentEntry: string,
): Removal[] {
  const checker = program.getTypeChecker();
  const baseline = exportSymbols(program, baselineEntry);
  const current = exportSymbols(program, currentEntry);
  const currentByName = new Map(current.map((symbol) => [symbol.name, symbol]));
  const baselineExports = exportNames(baseline, checker);
  const currentExports = exportNames(current, checker);
  const removals: Removal[] = [];

  for (const symbol of baseline) {
    const exportName = symbol.name;
    const counterpart = currentByName.get(exportName);
    if (!counterpart) {
      removals.push({ exportName, ...symbolRemoval(exportName, symbol, checker) });
      continue;
    }
    const walk: Walk = {
      checker,
      baselineRoot: dirname(dirname(baselineEntry)),
      baselineExports,
      currentExports,
      visited: new Map(),
      report: (removal) => removals.push({ exportName, ...removal }),
    };
    compareExport(
      walk,
      resolveAlias(symbol, checker),
      resolveAlias(counterpart, checker),
      exportName,
    );
  }
  return atDeclaringExport(removals, baseline, checker);
}

function symbolRemoval(
  path: string,
  symbol: ts.Symbol,
  checker: ts.TypeChecker,
): Omit<Removal, "exportName"> {
  return {
    path,
    declarations: symbol.declarations ?? [],
    deprecatedSince: deprecatedSince(symbol, checker),
  };
}

function exportNames(exports: readonly ts.Symbol[], checker: ts.TypeChecker): ExportNames {
  const names = new Map<ts.Symbol | ts.Type, string[]>();
  for (const symbol of exports) {
    const target = resolveAlias(symbol, checker);
    const keys =
      target.flags & ts.SymbolFlags.Type
        ? [target, checker.getDeclaredTypeOfSymbol(target)]
        : [target];
    for (const key of keys) {
      names.set(key, [...(names.get(key) ?? []), symbol.name]);
    }
  }
  return names;
}

function compareExport(walk: Walk, baseline: ts.Symbol, current: ts.Symbol, path: string): void {
  const { checker } = walk;
  if (baseline.flags & ts.SymbolFlags.Value && current.flags & ts.SymbolFlags.Value) {
    const types = alternatives(walk, [checker.getTypeOfSymbol(current)]);
    compareStructure(walk, checker.getTypeOfSymbol(baseline), types, path);
  }
  if (baseline.flags & ts.SymbolFlags.Type && current.flags & ts.SymbolFlags.Type) {
    const type = checker.getDeclaredTypeOfSymbol(current);
    compareStructure(
      walk,
      checker.getDeclaredTypeOfSymbol(baseline),
      alternatives(walk, [type]),
      path,
    );
    for (const { node, deprecatedSince } of writtenMembers(baseline, checker)) {
      const member = checker.getTypeFromTypeNode(node);
      if (!checker.isTypeAssignableTo(member, type)) {
        walk.report({
          path: `${path} ${checker.typeToString(member)}`,
          declarations: [node],
          deprecatedSince,
        });
      }
    }
  }
}

/** Reports the members of `baseline` that none of the `current` types has. */
function compareTypes(
  walk: Walk,
  baseline: ts.Type,
  current: readonly ts.Type[],
  path: string,
): void {
  const base = withoutNullish(baseline, walk.checker);
  const types = alternatives(walk, current);
  const references = types.flatMap((type) =>
    exportReferences(type, walk.currentExports, walk.checker),
  );
  for (const { names, typeArguments } of exportReferences(
    base,
    walk.baselineExports,
    walk.checker,
  )) {
    const same = references.filter((other) => other.names.some((name) => names.includes(name)));
    if (same.length > 0) {
      const others = same.map((reference) => reference.typeArguments);
      compareArguments(walk, typeArguments, others, path);
      return;
    }
  }
  compareStructure(walk, base, types, path);
}

function compareStructure(
  walk: Walk,
  baseline: ts.Type,
  current: readonly ts.Type[],
  path: string,
): void {
  const { checker } = walk;
  const acceptsAnything = current.some(
    ({ flags }) => (flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) !== 0,
  );
  if (current.length === 0 || acceptsAnything || current.includes(baseline)) {
    return;
  }
  if (baseline.isUnion()) {
    for (const member of baseline.types) {
      compareTypes(walk, member, current, path);
    }
    return;
  }
  const isObject = baseline.flags & (ts.TypeFlags.Object | ts.TypeFlags.Intersection);
  if (!isObject || isVisited(walk, baseline, current)) {
    return;
  }
  if (isLibraryType(walk, baseline)) {
    const others = current
      .filter((type) => isSameGeneric(baseline, type, checker))
      .map((type) => referenceArguments(type, checker));
    compareArguments(walk, referenceArguments(baseline, checker), others, path);
    return;
  }
  compareProperties(walk, baseline, current, path);
  compareSignatures(walk, baseline, current, path);
  for (const { keyType, type } of checker.getIndexInfosOfType(baseline)) {
    const values = current.flatMap((candidate) =>
      checker
        .getIndexInfosOfType(candidate)
        .filter((info) => info.keyType === keyType)
        .map((info) => info.type),
    );
    compareTypes(walk, type, values, `${path}[${checker.typeToString(keyType)}]`);
  }
}

function compareProperties(
  walk: Walk,
  baseline: ts.Type,
  current: readonly ts.Type[],
  path: string,
): void {
  const { checker } = walk;
  for (const property of checker.getPropertiesOfType(baseline)) {
    if (!isNamed(property) || isPrivate(property)) {
      continue;
    }
    const propertyPath = path + memberPath(property.name);
    const types = current.flatMap((type) => propertyType(type, property.name, checker) ?? []);
    if (types.length === 0) {
      walk.report(symbolRemoval(propertyPath, property, checker));
    } else {
      compareTypes(walk, checker.getTypeOfSymbol(property), types, propertyPath);
    }
  }
}

function compareSignatures(
  walk: Walk,
  baseline: ts.Type,
  current: readonly ts.Type[],
  path: string,
): void {
  const { checker } = walk;
  for (const kind of [ts.SignatureKind.Call, ts.SignatureKind.Construct]) {
    const counterparts = current.flatMap((type) => checker.getSignaturesOfType(type, kind));
    for (const signature of checker.getSignaturesOfType(baseline, kind)) {
      signature.parameters.forEach((parameter, index) => {
        const type = parameterType(signature, index, checker);
        const types = counterparts.flatMap((other) => parameterType(other, index, checker) ?? []);
        if (type) {
          compareTypes(walk, type, types, `${path}(${parameter.name})`);
        }
      });
      const returned = counterparts.map((other) => checker.getReturnTypeOfSignature(other));
      compareTypes(walk, checker.getReturnTypeOfSignature(signature), returned, `${path}()`);
    }
  }
}

function compareArguments(
  walk: Walk,
  baseline: readonly ts.Type[],
  current: readonly (readonly ts.Type[])[],
  path: string,
): void {
  baseline.forEach((argument, index) => {
    const types = current.flatMap((typeArguments) => typeArguments[index] ?? []);
    compareTypes(walk, argument, types, path);
  });
}

/** Each type with its union members, and a type parameter as its constraint. */
function alternatives({ checker }: Walk, types: readonly ts.Type[]): ts.Type[] {
  const found = types.flatMap((type) => {
    const resolved =
      type.flags & ts.TypeFlags.Instantiable
        ? (checker.getBaseConstraintOfType(type) ?? checker.getUnknownType())
        : type;
    const present = withoutNullish(resolved, checker);
    return present.isUnion() ? [present, ...present.types] : [present];
  });
  return [...new Set(found)];
}

function withoutNullish(type: ts.Type, checker: ts.TypeChecker): ts.Type {
  // On a type parameter, getNonNullableType would add an intersection with `{}`.
  return type.isUnion() ? checker.getNonNullableType(type) : type;
}

function exportReferences(
  type: ts.Type,
  exports: ExportNames,
  checker: ts.TypeChecker,
): ExportReference[] {
  // The public type hides that an intrinsic or a literal type has no symbol.
  const symbol = type.symbol as ts.Symbol | undefined;
  const candidates = [
    { key: type, typeArguments: [] },
    { key: type.aliasSymbol, typeArguments: type.aliasTypeArguments ?? [] },
    { key: symbol, typeArguments: referenceArguments(type, checker) },
  ];
  return candidates.flatMap(({ key, typeArguments }) => {
    const names = key && exports.get(key);
    return names ? [{ names, typeArguments }] : [];
  });
}

function isVisited({ visited }: Walk, baseline: ts.Type, current: readonly ts.Type[]): boolean {
  const seen = visited.get(baseline) ?? [];
  if (
    seen.some(
      (types) => types.length === current.length && types.every((type, i) => type === current[i]),
    )
  ) {
    return true;
  }
  visited.set(baseline, [...seen, current]);
  return false;
}

/** The members of a library's own type are not the package's API; the assertions compare them. */
function isLibraryType({ checker, baselineRoot }: Walk, type: ts.Type): boolean {
  if (checker.isTupleType(type)) {
    return true;
  }
  return (
    (type.isClassOrInterface() || isReference(type)) &&
    !type.symbol.declarations?.some((declaration) =>
      declaration.getSourceFile().fileName.startsWith(`${baselineRoot}/`),
    )
  );
}

function isSameGeneric(baseline: ts.Type, current: ts.Type, checker: ts.TypeChecker): boolean {
  return (
    isReference(baseline) &&
    isReference(current) &&
    (baseline.target === current.target ||
      (checker.isArrayLikeType(baseline) && checker.isArrayLikeType(current)))
  );
}

function referenceArguments(type: ts.Type, checker: ts.TypeChecker): readonly ts.Type[] {
  return isReference(type) ? checker.getTypeArguments(type) : [];
}

/** Mapped types also have a `target`, so only the flag tells a reference apart. */
function isReference(type: ts.Type): type is ts.TypeReference {
  return (
    (type.flags & ts.TypeFlags.Object) !== 0 &&
    // The Object flag guarantees an ObjectType.
    ((type as ts.ObjectType).objectFlags & ts.ObjectFlags.Reference) !== 0
  );
}

function propertyType(type: ts.Type, name: string, checker: ts.TypeChecker): ts.Type | undefined {
  const property = checker.getPropertyOfType(type, name);
  return property && !isPrivate(property)
    ? checker.getTypeOfSymbol(property)
    : checker.getIndexTypeOfType(type, ts.IndexKind.String);
}

function parameterType(
  { parameters }: ts.Signature,
  index: number,
  checker: ts.TypeChecker,
): ts.Type | undefined {
  const last = parameters.at(-1);
  const isRest =
    last?.valueDeclaration !== undefined &&
    ts.isParameter(last.valueDeclaration) &&
    ts.isRestParameter(last.valueDeclaration);
  if (isRest && index >= parameters.length - 1) {
    const type = checker.getTypeOfSymbol(last);
    return checker.getIndexTypeOfType(type, ts.IndexKind.Number) ?? type;
  }
  const parameter = parameters[index];
  return parameter && checker.getTypeOfSymbol(parameter);
}

/**
 * False for `unique symbol` keys and `#private` names, which two copies of a declaration never
 * share. TypeScript escapes both with this prefix.
 */
function isNamed({ escapedName }: ts.Symbol): boolean {
  return !/^__[@#]/.test(escapedName.toString());
}

function isPrivate(symbol: ts.Symbol): boolean {
  return (symbol.declarations ?? []).some(
    (declaration) => (ts.getCombinedModifierFlags(declaration) & ts.ModifierFlags.Private) !== 0,
  );
}

function memberPath(name: string): string {
  return /^[\p{ID_Start}$_][\p{ID_Continue}$]*$/u.test(name)
    ? `.${name}`
    : `[${JSON.stringify(name)}]`;
}

/** Drops what another export only passes on, for example through `Omit` or `extends`. */
function atDeclaringExport(
  removals: readonly Removal[],
  baseline: readonly ts.Symbol[],
  checker: ts.TypeChecker,
): Removal[] {
  const owners = new Map(
    baseline.map((symbol) => [symbol.name, resolveAlias(symbol, checker).declarations ?? []]),
  );
  const declares = (exportName: string, declaration: ts.Node): boolean =>
    ts.findAncestor(declaration, (node) =>
      (owners.get(exportName) ?? []).some((owner) => owner === node),
    ) !== undefined;

  const reported = new Set(
    removals.flatMap(({ exportName, declarations }) =>
      declarations.filter((declaration) => declares(exportName, declaration)),
    ),
  );
  return removals.filter(
    ({ exportName, declarations }) =>
      declarations.length === 0 ||
      declarations.some((declaration) => declares(exportName, declaration)) ||
      !declarations.every((declaration) => reported.has(declaration)),
  );
}
