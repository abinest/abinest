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
const ALLOWED_ATTR = ["href", "rel", "target", "class"];
const LANGUAGE_NAME = /^[\w+-]+$/;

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

export function renderMessageMarkdown(source: string): string {
  if (source.trim().length === 0) {
    return "";
  }
  const html = markdown.render(source);
  const clean = DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
  });
  return typeof clean === "string" ? clean : String(clean);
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
