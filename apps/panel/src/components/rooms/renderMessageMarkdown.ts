import { EVERYONE_MENTION_ID, inlineTokens, type MessageEmbed } from "@abinest/contracts";
import DOMPurify from "dompurify";
import MarkdownIt from "markdown-it";

import { highlightMessageCode } from "@/components/rooms/codeHighlight";

const DISABLED_RULES = ["heading", "blockquote", "hr", "lheading", "image", "table"] as const;

const ALLOWED_TAGS = [
  "div",
  "p",
  "br",
  "strong",
  "em",
  "code",
  "pre",
  "span",
  "a",
  "ul",
  "ol",
  "li",
];
const ALLOWED_ATTR = ["href", "rel", "target", "class", "data-message-token"];
const LANGUAGE_NAME = /^[\w+-]+$/;

export interface MessageMentionMeta {
  kind: "USER" | "EVERYONE" | "COMMAND" | "EMBED";
  label: string;
  userId?: string;
  /** For `EMBED`: the card the token points at, when the message's `embeds` lists it. */
  embed?: MessageEmbed;
}

export interface RenderedMessageBody {
  html: string;
  mentions: MessageMentionMeta[];
}

export type MentionLabelByUserId = ReadonlyMap<string, string>;
export type EmbedById = ReadonlyMap<string, MessageEmbed>;

interface MentionRenderEnv {
  mentions: MessageMentionMeta[];
  labels: MentionLabelByUserId;
  embeds: EmbedById;
}

const markdown = new MarkdownIt({
  html: false,
  linkify: false,
  breaks: false,
  highlight: highlightMessageCode,
});
markdown.disable([...DISABLED_RULES], true);

// The image rule is disabled. Capture the syntax before the link rule so
// `![alt](url)` stays literal text and the URL is not fetched.
markdown.inline.ruler.before("link", "image_as_text", (state, silent) => {
  if (state.src.charCodeAt(state.pos) !== 0x21) {
    return false;
  }
  const match = /^!\[[^\]]*]\([^)\n]*\)/.exec(state.src.slice(state.pos));
  if (!match) {
    return false;
  }
  if (!silent) {
    const token = state.push("text", "", 0);
    token.content = match[0];
  }
  state.pos += match[0].length;
  return true;
});

markdown.renderer.rules.fence = (tokens, idx) =>
  renderFence(tokens[idx]?.info, tokens[idx]?.content);
markdown.renderer.rules.code_block = (tokens, idx) =>
  renderCodeCard("", tokens[idx]?.content ?? "");

markdown.validateLink = (url) => isAllowedMessageLink(url);

// Contracts owns the `<kind:id>` grammar so the API index and this renderer agree.
markdown.use(inlineTokens);

markdown.renderer.rules.inline_token = (tokens, idx, _options, env) => {
  const token = tokens[idx];
  if (!token) {
    return "";
  }
  const meta = token.meta as { kind: string; id: string };
  const mentionEnv = env as MentionRenderEnv | undefined;
  const resolved = resolveTokenMeta(meta, mentionEnv?.labels, mentionEnv?.embeds);
  if (!resolved || !mentionEnv?.mentions) {
    return markdown.utils.escapeHtml(token.content);
  }
  const index = mentionEnv.mentions.length;
  mentionEnv.mentions.push(resolved);
  const slotClass = resolved.kind === "EMBED" ? "message-embed-slot" : "message-mention-slot";
  // Non-empty so DOMPurify keeps the slot; Vue replaces contents with NTag or the card.
  return `<span class="${slotClass}" data-message-token="${index}">\u200b</span>`;
};

function resolveTokenMeta(
  meta: { kind: string; id: string },
  labels: MentionLabelByUserId | undefined,
  embeds: EmbedById | undefined,
): MessageMentionMeta | undefined {
  if (meta.kind === "mention") {
    if (meta.id === EVERYONE_MENTION_ID) {
      return { kind: "EVERYONE", label: "@everyone" };
    }
    return { kind: "USER", userId: meta.id, label: labels?.get(meta.id) ?? meta.id };
  }
  if (meta.kind === "command") {
    return { kind: "COMMAND", label: `/${meta.id}` };
  }
  if (meta.kind === "plugin") {
    const embed = embeds?.get(meta.id);
    return {
      kind: "EMBED",
      label: embed ? `[${embed.kind}]` : "[plugin]",
      ...(embed ? { embed } : {}),
    };
  }
  return undefined;
}

const renderLinkOpen = markdown.renderer.rules.link_open;
markdown.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  const rawHref = token?.attrGet("href");
  const href = typeof rawHref === "string" ? rawHref : "";
  if (isHttpLink(href)) {
    token?.attrSet("target", "_blank");
    token?.attrSet("rel", "noopener noreferrer");
  }
  if (renderLinkOpen) {
    return renderLinkOpen(tokens, idx, options, env, self);
  }
  return self.renderToken(tokens, idx, options);
};

export function isAllowedMessageLink(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return false;
  }
  if (trimmed.toLowerCase().startsWith("mailto:")) {
    return trimmed.slice("mailto:".length).trim().length > 0;
  }
  return isHttpLink(trimmed);
}

export function renderMessageBody(
  source: string,
  labels: MentionLabelByUserId = new Map(),
  embeds: EmbedById = new Map(),
): RenderedMessageBody {
  if (source.trim().length === 0) {
    return { html: "", mentions: [] };
  }
  const env: MentionRenderEnv = { mentions: [], labels, embeds };
  const html = markdown.render(source, env as unknown as Record<string, unknown>);
  const clean = DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
  });
  return {
    html: typeof clean === "string" ? clean : String(clean),
    mentions: env.mentions,
  };
}

/** Sanitized HTML only; mention slots stay empty (use `renderMessageBody` + NTag). */
export function renderMessageMarkdown(source: string): string {
  return renderMessageBody(source).html;
}

function renderFence(info: string | undefined, content: string | undefined): string {
  const language = info ? (markdown.utils.unescapeAll(info).trim().split(/\s+/)[0] ?? "") : "";
  return renderCodeCard(LANGUAGE_NAME.test(language) ? language : "", content ?? "");
}

function renderCodeCard(language: string, content: string): string {
  const highlighted = highlightMessageCode(content, language);
  const code = highlighted.length > 0 ? highlighted : markdown.utils.escapeHtml(content);
  const className = language.length > 0 ? ` class="language-${language}"` : "";
  const header =
    language.length > 0
      ? `<div class="message-code-header"><span class="message-code-language">${markdown.utils.escapeHtml(language)}</span></div>`
      : "";
  return `<div class="message-code-block">${header}<pre><code${className}>${code}</code></pre></div>\n`;
}

function isHttpLink(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}
