import DOMPurify from "dompurify";
import MarkdownIt from "markdown-it";

const ALLOWED_TAGS = [
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "p",
  "br",
  "strong",
  "em",
  "s",
  "code",
  "pre",
  "a",
  "ul",
  "ol",
  "li",
  "blockquote",
  "hr",
];
const ALLOWED_ATTR = ["href", "rel", "target"];
const ALLOWED_URI = /^(?:https?:|mailto:)/i;

// The text comes from a third-party registry: raw HTML and images stay off.
const markdown = new MarkdownIt({ html: false, linkify: false, breaks: false });
markdown.disable(["image", "table"], true);

// With the image rule off, keep `![alt](url)` as literal text so the link rule cannot turn it into a link.
markdown.inline.ruler.before("link", "image_as_text", (state, silent) => {
  if (state.src.charCodeAt(state.pos) !== 0x21) {
    return false;
  }
  const match = /^!\[[^\]]*]\([^)\n]*\)/.exec(state.src.slice(state.pos));
  if (!match) {
    return false;
  }
  if (!silent) {
    state.push("text", "", 0).content = match[0];
  }
  state.pos += match[0].length;
  return true;
});

markdown.validateLink = (url) => ALLOWED_URI.test(url.trim());

const renderLinkOpen = markdown.renderer.rules.link_open;
markdown.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  token?.attrSet("target", "_blank");
  token?.attrSet("rel", "noopener noreferrer");
  return renderLinkOpen
    ? renderLinkOpen(tokens, idx, options, env, self)
    : self.renderToken(tokens, idx, options);
};

export function renderPluginChangelog(source: string): string {
  if (source.trim().length === 0) {
    return "";
  }
  return DOMPurify.sanitize(markdown.render(source), {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOWED_URI_REGEXP: ALLOWED_URI,
  });
}

export function repositoryUrl(repository: string): string | null {
  return /^[\w.-]+\/[\w.-]+$/.test(repository) ? `https://github.com/${repository}` : null;
}
