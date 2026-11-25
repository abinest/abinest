import { EVERYONE_MENTION_ID, parseMessageBlocks } from "./inline-token";

export const MESSAGE_PREVIEW_MAX_LENGTH = 80;

/**
 * One plain-text line for banners, quoted rows and search results: markdown marks are dropped,
 * tokens are shown as `@label` / `/command` / `[kind]`, and only the first non-empty line is kept.
 * `labels` maps user ids to display names; an unknown id falls back to the id itself.
 * `embedKinds` maps plugin embed ids to their kind; an unknown embed shows as `[plugin]`.
 */
export function messagePreview(
  body: string,
  labels: Readonly<Record<string, string>> = {},
  maxLength = MESSAGE_PREVIEW_MAX_LENGTH,
  embedKinds: Readonly<Record<string, string>> = {},
): string {
  const line = firstLine(body, labels, embedKinds);
  return line.length > maxLength ? `${line.slice(0, maxLength)}…` : line;
}

function firstLine(
  body: string,
  labels: Readonly<Record<string, string>>,
  embedKinds: Readonly<Record<string, string>>,
): string {
  for (const block of parseMessageBlocks(body)) {
    if (block.type === "fence" || block.type === "code_block") {
      const line = block.content.split(/\r?\n/).find((candidate) => candidate.trim().length > 0);
      if (line !== undefined) {
        return line.trim();
      }
      continue;
    }
    if (block.type !== "inline") {
      continue;
    }
    let text = "";
    for (const child of block.children ?? []) {
      if (child.type === "softbreak" || child.type === "hardbreak") {
        if (text.trim().length > 0) {
          return text.trim();
        }
        text = "";
        continue;
      }
      if (child.type === "inline_token") {
        const meta = child.meta as { kind: string; id: string };
        text += tokenText(meta, child.content, labels, embedKinds);
        continue;
      }
      if (child.type === "text" || child.type === "text_special" || child.type === "code_inline") {
        text += child.content;
      }
    }
    if (text.trim().length > 0) {
      return text.trim();
    }
  }
  return "";
}

function tokenText(
  meta: { kind: string; id: string },
  raw: string,
  labels: Readonly<Record<string, string>>,
  embedKinds: Readonly<Record<string, string>>,
): string {
  if (meta.kind === "mention") {
    if (meta.id === EVERYONE_MENTION_ID) {
      return "@everyone";
    }
    const label = labels[meta.id]?.trim();
    return `@${label && label.length > 0 ? label : meta.id}`;
  }
  if (meta.kind === "command") {
    return `/${meta.id}`;
  }
  if (meta.kind === "plugin") {
    return `[${embedKinds[meta.id] ?? "plugin"}]`;
  }

  return raw;
}
