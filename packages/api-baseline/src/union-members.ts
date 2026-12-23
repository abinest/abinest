import ts from "typescript";

import { isLiteralUnion } from "./assertions.js";
import { commentVersion } from "./deprecation.js";

export interface UnionMember {
  node: ts.LiteralTypeNode;
  deprecatedSince: string | undefined;
}

/** The literals written in the declaration of a literal union; a derived union has none. */
export function writtenMembers(symbol: ts.Symbol, checker: ts.TypeChecker): UnionMember[] {
  const declaration = symbol.declarations?.find(ts.isTypeAliasDeclaration);
  if (!declaration || !isLiteralUnion(checker.getDeclaredTypeOfSymbol(symbol))) {
    return [];
  }
  const { type } = declaration;
  const nodes = ts.isUnionTypeNode(type) ? type.types : [type];
  return nodes.flatMap((node, index) => {
    const previous = nodes[index - 1];
    return ts.isLiteralTypeNode(node)
      ? [{ node, deprecatedSince: commentVersion(commentsAbove(node, previous, type.pos)) }]
      : [];
  });
}

/** TypeScript attaches no JSDoc to a union member, so its comments are read from the text. */
function commentsAbove(node: ts.Node, previous: ts.Node | undefined, unionStart: number): string {
  const source = node.getSourceFile();
  const gap = source.text.slice(previous?.end ?? unionStart, node.getStart(source));
  const comments: string[] = [];
  let isPastBar = previous === undefined;
  for (const { 0: token, index } of gap.matchAll(/\/\*[\s\S]*?\*\/|\/\/.*|\|/g)) {
    if (token === "|") {
      isPastBar = true;
    } else if (isPastBar || gap.slice(0, index).includes("\n")) {
      // Before the bar on the previous member's line, a comment belongs to that member.
      comments.push(token);
    }
  }
  return comments.join("\n");
}
