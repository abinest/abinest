import ts from "typescript";

import { isLiteralUnion } from "./assertions.js";
import { commentTag, tagVersion } from "./deprecation.js";

export interface UnionMember {
  node: ts.LiteralTypeNode;
  deprecatedSince: string | undefined;
}

interface Comment {
  text: string;
  start: number;
}

/** The literals written in the declaration of a literal union; a derived union has none. */
export function writtenMembers(symbol: ts.Symbol, checker: ts.TypeChecker): UnionMember[] {
  const declaration = symbol.declarations?.find(ts.isTypeAliasDeclaration);
  if (!declaration || !isLiteralUnion(checker.getDeclaredTypeOfSymbol(symbol))) {
    return [];
  }
  return literalMembers(declaration.type).map(({ node, comments }) => ({
    node,
    deprecatedSince: tagVersion(commentTag(comments.map(({ text }) => text).join("\n"))),
  }));
}

/** The literals of a union, or a single literal, with the comments above each. */
export function literalMembers(
  type: ts.TypeNode,
): { node: ts.LiteralTypeNode; comments: Comment[] }[] {
  const nodes = ts.isUnionTypeNode(type) ? type.types : [type];
  return nodes.flatMap((node, index) =>
    ts.isLiteralTypeNode(node)
      ? [{ node, comments: commentsAbove(node, nodes[index - 1], type.pos) }]
      : [],
  );
}

/** TypeScript attaches no JSDoc to a union member, so its comments are read from the text. */
function commentsAbove(
  node: ts.Node,
  previous: ts.Node | undefined,
  unionStart: number,
): Comment[] {
  const source = node.getSourceFile();
  const gapStart = previous?.end ?? unionStart;
  const gap = source.text.slice(gapStart, node.getStart(source));
  const comments: Comment[] = [];
  let isPastBar = previous === undefined;
  for (const { 0: token, index } of gap.matchAll(/\/\*[\s\S]*?\*\/|\/\/.*|\|/g)) {
    if (token === "|") {
      isPastBar = true;
    } else if (isPastBar || gap.slice(0, index).includes("\n")) {
      // Before the bar on the previous member's line, a comment belongs to that member.
      comments.push({ text: token, start: gapStart + index });
    }
  }
  return comments;
}
