import { relative } from "node:path";

import ts from "typescript";

import { commentTag, tagVersion } from "./deprecation.js";
import { toPosix } from "./import-path.js";
import { literalMembers } from "./union-members.js";

export interface InvalidTag {
  /** Relative to the checked package. */
  file: string;
  line: number;
  text: string;
}

/** The `@deprecated` tags in the files under `roots` that do not start with a version. */
export function findInvalidTags(
  program: ts.Program,
  dir: string,
  roots: readonly string[],
): InvalidTag[] {
  return program
    .getSourceFiles()
    .filter(({ fileName }) => roots.some((root) => fileName.startsWith(`${root}/`)))
    .flatMap((source) =>
      invalidTags(source).map(({ position, tag }) => ({
        file: toPosix(relative(dir, source.fileName)),
        line: source.getLineAndCharacterOfPosition(position).line + 1,
        text: `@deprecated ${ts.getTextOfJSDocComment(tag.comment) ?? ""}`.trim(),
      })),
    );
}

function invalidTags(source: ts.SourceFile): { position: number; tag: ts.JSDocTag }[] {
  const tags = new Map<number, ts.JSDocTag>();
  const visit = (node: ts.Node): void => {
    for (const tag of ts.getAllJSDocTags(node, ts.isJSDocDeprecatedTag)) {
      tags.set(tag.getStart(source), tag);
    }
    if (
      ts.isUnionTypeNode(node) ||
      (ts.isLiteralTypeNode(node) && !ts.isUnionTypeNode(node.parent))
    ) {
      for (const { text, start } of literalMembers(node).flatMap(({ comments }) => comments)) {
        const tag = commentTag(text);
        if (tag) {
          tags.set(start + tag.pos, tag);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return [...tags]
    .filter(([, tag]) => tagVersion(tag) === undefined)
    .sort(([a], [b]) => a - b)
    .map(([position, tag]) => ({ position, tag }));
}
