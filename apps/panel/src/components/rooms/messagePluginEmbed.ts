import { serializeInlineToken } from "@abinest/contracts";
import { Node } from "@tiptap/vue-3";

// Same id grammar as the inline token pattern in contracts, anchored for a bare id.
const TOKEN_ID = /^[A-Za-z0-9_-]{1,128}$/;
const PLUGIN_TOKEN = /^<plugin:([A-Za-z0-9_-]{1,128})>/;
const PLUGIN_TOKEN_START = /<plugin:/;

export const PLUGIN_EMBED_NODE = "pluginEmbed";

/** Fallback chip text for a card whose kind the message does not carry (for example a draft). */
export const UNKNOWN_EMBED_LABEL = "[plugin]";

export function embedChipLabel(kind: string | undefined): string {
  return kind ? `[${kind}]` : UNKNOWN_EMBED_LABEL;
}

/** True when `id` can sit in a `<plugin:id>` token. */
export function isEmbedTokenId(id: unknown): id is string {
  return typeof id === "string" && TOKEN_ID.test(id);
}

interface PluginEmbedApi {
  /** Embed id to kind, from the message being edited. */
  resolveKind: (embedId: string) => string | undefined;
}

/** Inline atom that serializes to `<plugin:{embedId}>` and shows the card kind as `[kind]`. */
export function createMessagePluginEmbed(api: PluginEmbedApi) {
  return Node.create({
    name: PLUGIN_EMBED_NODE,
    group: "inline",
    inline: true,
    atom: true,
    selectable: true,

    addAttributes() {
      return {
        id: { default: null },
        kind: { default: null },
      };
    },

    parseHTML() {
      return [{ tag: "span[data-plugin-embed]" }];
    },

    renderHTML({ node }) {
      const kind = typeof node.attrs.kind === "string" ? node.attrs.kind : undefined;
      return [
        "span",
        {
          class: "message-plugin-embed",
          "data-plugin-embed": String(node.attrs.id ?? ""),
        },
        embedChipLabel(kind),
      ];
    },

    renderText({ node }) {
      return embedChipLabel(typeof node.attrs.kind === "string" ? node.attrs.kind : undefined);
    },

    // TipTap markdown hooks, same shape as the mention and command atoms.
    ...({
      markdownTokenizer: {
        name: PLUGIN_EMBED_NODE,
        level: "inline",
        start(src: string) {
          return src.search(PLUGIN_TOKEN_START);
        },
        tokenize(src: string) {
          const match = PLUGIN_TOKEN.exec(src);
          if (!match) {
            return undefined;
          }
          const id = match[1] ?? "";
          return {
            type: PLUGIN_EMBED_NODE,
            raw: match[0],
            attributes: { id, kind: api.resolveKind(id) ?? null },
          };
        },
      },
      parseMarkdown: (
        token: { attributes?: Record<string, string | null> },
        helpers: { createNode: (name: string, attrs: Record<string, unknown>) => unknown },
      ) => {
        const attrs = token.attributes ?? {};
        return helpers.createNode(PLUGIN_EMBED_NODE, {
          id: attrs.id ?? null,
          kind: attrs.kind ?? null,
        });
      },
      renderMarkdown: (node: { attrs?: Record<string, string | null> }) =>
        serializeInlineToken("plugin", node.attrs?.id ?? ""),
    } as Record<string, unknown>),
  });
}
