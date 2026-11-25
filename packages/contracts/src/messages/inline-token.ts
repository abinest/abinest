import MarkdownIt from "markdown-it";

/**
 * Inline token grammar for stored message bodies: `<kind:id>`.
 * The tokenizer is a markdown-it rule so the API index, the panel renderer and the
 * editor agree on which sequences are tokens (code spans and blocks never hold one).
 */

export const INLINE_TOKEN_KINDS = ["mention", "command", "plugin"] as const;

export type InlineTokenKind = (typeof INLINE_TOKEN_KINDS)[number];

export const EVERYONE_MENTION_ID = "everyone";

export const INLINE_TOKEN_PATTERN = /^<([a-z][a-z0-9-]{0,31}):([A-Za-z0-9_-]{1,128})>/;

export interface InlineToken {
  /** Any kind matching the grammar, known or not. */
  kind: string;
  id: string;
  /** The exact source text of the token. */
  raw: string;
}

export interface LeadingCommand {
  name: string;
  args: string;
}

export function isKnownInlineTokenKind(kind: string): kind is InlineTokenKind {
  return (INLINE_TOKEN_KINDS as readonly string[]).includes(kind);
}

export function serializeInlineToken(kind: InlineTokenKind, id: string): string {
  const token = `<${kind}:${id}>`;
  if (!INLINE_TOKEN_PATTERN.test(token)) {
    throw new Error(`Invalid inline token: ${kind}:${id}`);
  }
  return token;
}

/** markdown-it plugin: emits one `inline_token` per grammar match. */
export function inlineTokens(md: InstanceType<typeof MarkdownIt>): void {
  // Runs before `link` (and so before `autolink`), which would read `<mention:u1>` as a URL.
  md.inline.ruler.before("link", "inline_token", (state, silent) => {
    if (state.src.charCodeAt(state.pos) !== 0x3c) {
      return false;
    }
    const match = INLINE_TOKEN_PATTERN.exec(state.src.slice(state.pos));
    if (!match) {
      return false;
    }
    if (!silent) {
      const token = state.push("inline_token", "", 0);
      token.content = match[0];
      token.meta = { kind: match[1] ?? "", id: match[2] ?? "" };
    }
    state.pos += match[0].length;
    return true;
  });
}

// Same disabled block rules as the panel renderer, so both classify a body the same way.
const DISABLED_RULES = ["heading", "blockquote", "hr", "lheading", "image", "table"] as const;

const tokenizer = new MarkdownIt({ html: false, linkify: false, breaks: false });
tokenizer.disable([...DISABLED_RULES], true);
tokenizer.use(inlineTokens);

function toInlineToken(token: { content: string; meta: unknown }): InlineToken {
  const meta = token.meta as { kind: string; id: string };
  return { kind: meta.kind, id: meta.id, raw: token.content };
}

/** Parsed block tokens for a body, sharing this module's rules (used by previews). */
export function parseMessageBlocks(body: string): ReturnType<typeof tokenizer.parse> {
  return tokenizer.parse(body, {});
}

/** Every token outside code, in appearance order (duplicates kept). */
export function extractInlineTokens(body: string): InlineToken[] {
  if (body.length === 0) {
    return [];
  }
  const found: InlineToken[] = [];
  for (const block of tokenizer.parse(body, {})) {
    for (const child of block.children ?? []) {
      if (child.type === "inline_token") {
        found.push(toInlineToken(child));
      }
    }
  }
  return found;
}

/** The command a body invokes: a `command` token that starts the body. */
export function parseLeadingCommand(body: string): LeadingCommand | undefined {
  const blocks = tokenizer.parse(body, {});
  const first = blocks[0];
  const inline = blocks[1];
  if (first?.type !== "paragraph_open" || inline?.type !== "inline") {
    return undefined;
  }
  const lead = inline.children?.[0];
  if (lead?.type !== "inline_token") {
    return undefined;
  }
  const token = toInlineToken(lead);
  if (token.kind !== "command") {
    return undefined;
  }
  const start = body.indexOf(token.raw);
  return { name: token.id, args: body.slice(start + token.raw.length).trim() };
}
