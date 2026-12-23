import ts from "typescript";

import { applyEdits, type TextEdit } from "./text-edits.js";

/** Texts of the files under `root` without the given members, by file name. */
export function dropDeclarations(nodes: Iterable<ts.Node>, root: string): Map<string, string> {
  const editsByFile = new Map<ts.SourceFile, TextEdit[]>();
  for (const node of new Set(nodes)) {
    const source = node.getSourceFile();
    const edit = source.fileName.startsWith(`${root}/`) ? removal(node, source) : undefined;
    if (edit) {
      editsByFile.set(source, [...(editsByFile.get(source) ?? []), edit]);
    }
  }
  return new Map(
    [...editsByFile].map(([source, edits]) => [
      source.fileName,
      applyEdits(
        source.text,
        edits.filter((edit) => !edits.some((other) => contains(other, edit))),
      ),
    ]),
  );
}

function removal(node: ts.Node, source: ts.SourceFile): TextEdit | undefined {
  if (ts.isLiteralTypeNode(node)) {
    return { start: node.getStart(source), end: node.end, text: "never" };
  }
  if (ts.isEnumMember(node)) {
    const separator = /^\s*,/.exec(source.text.slice(node.end))?.[0] ?? "";
    return { start: node.pos, end: node.end + separator.length, text: "" };
  }
  return ts.isTypeElement(node) || ts.isClassElement(node)
    ? { start: node.pos, end: node.end, text: "" }
    : undefined;
}

function contains(outer: TextEdit, inner: TextEdit): boolean {
  return outer !== inner && outer.start <= inner.start && inner.end <= outer.end;
}
