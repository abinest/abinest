import { EVERYONE_MENTION_TOKEN, serializeUserMention } from "@abinest/contracts";
import Mention from "@tiptap/extension-mention";
import { PluginKey } from "@tiptap/pm/state";
import { type SuggestionProps } from "@tiptap/suggestion";
import { VueRenderer } from "@tiptap/vue-3";
import { type Component } from "vue";

import MentionSuggestionList from "@/components/rooms/MentionSuggestionList.vue";

export const EVERYONE_MENTION_ID = "everyone";

export type MentionSuggestionItem =
  | { kind: "everyone"; id: typeof EVERYONE_MENTION_ID; label: string }
  | {
      kind: "user";
      id: string;
      label: string;
      name: string | null;
      email: string;
      avatarUpdatedAt: string | Date | null;
    };

interface MentionListRef {
  onKeyDown: (event: KeyboardEvent) => boolean;
}

interface SuggestionApi {
  items: (props: { query: string }) => Promise<MentionSuggestionItem[]>;
  onOpenChange?: (open: boolean) => void;
  /** When false, `@` stays plain text and no candidate search runs. */
  isEnabled?: () => boolean;
  /** Resolve display label when parsing `@<user:id>` from stored markdown. */
  resolveLabel?: (userId: string) => string | undefined;
}

/** TipTap mention atom that serializes to `@<user:id>` / `@everyone`. */
export function createMessageMention(suggestion: SuggestionApi) {
  return Mention.extend({
    addAttributes() {
      return {
        ...this.parent?.(),
        mentionKind: {
          default: "USER",
          parseHTML: (element) => element.getAttribute("data-mention-kind") ?? "USER",
          renderHTML: (attributes) => {
            const kind: unknown = attributes.mentionKind;
            if (typeof kind !== "string" || kind.length === 0) {
              return {};
            }
            return { "data-mention-kind": kind };
          },
        },
      };
    },

    // TipTap markdown hooks override the default `[mention id="…"]` shortcode.
    ...({
      markdownTokenizer: {
        name: "mention",
        level: "inline",
        start(src: string) {
          const userIdx = src.search(/@<user:[^>\s]+>/);
          const everyoneIdx = src.search(/@everyone\b/);
          const indices = [userIdx, everyoneIdx].filter((index) => index >= 0);
          return indices.length > 0 ? Math.min(...indices) : -1;
        },
        tokenize(src: string) {
          const everyone = /^@everyone\b/.exec(src);
          if (everyone) {
            return {
              type: "mention",
              raw: everyone[0],
              attributes: {
                id: EVERYONE_MENTION_ID,
                label: "everyone",
                mentionKind: "EVERYONE",
              },
            };
          }
          const user = /^@<user:([^>\s]+)>/.exec(src);
          if (!user) {
            return undefined;
          }
          const id = user[1] ?? "";
          const label = suggestion.resolveLabel?.(id) ?? id;
          return {
            type: "mention",
            raw: user[0],
            attributes: {
              id,
              label,
              mentionKind: "USER",
            },
          };
        },
      },
      parseMarkdown: (
        token: { attributes?: Record<string, string> },
        helpers: { createNode: (name: string, attrs: Record<string, unknown>) => unknown },
      ) => {
        const attrs = token.attributes ?? {};
        return helpers.createNode("mention", {
          id: attrs.id ?? null,
          label: attrs.label ?? null,
          mentionKind: attrs.mentionKind ?? "USER",
          mentionSuggestionChar: "@",
        });
      },
      renderMarkdown: (node: { attrs?: Record<string, string | null> }) => {
        const attrs = node.attrs ?? {};
        if (attrs.mentionKind === "EVERYONE" || attrs.id === EVERYONE_MENTION_ID) {
          return EVERYONE_MENTION_TOKEN;
        }
        return serializeUserMention(attrs.id ?? "");
      },
    } as Record<string, unknown>),
  }).configure({
    HTMLAttributes: {
      class: "message-mention",
    },
    renderText({ node }) {
      if (node.attrs.mentionKind === "EVERYONE" || node.attrs.id === EVERYONE_MENTION_ID) {
        return EVERYONE_MENTION_TOKEN;
      }
      return `@${node.attrs.label ?? node.attrs.id ?? ""}`;
    },
    suggestion: {
      char: "@",
      pluginKey: new PluginKey("messageMention"),
      allowSpaces: false,
      allow: () => suggestion.isEnabled?.() ?? true,
      items: async ({ query }) => {
        if (!(suggestion.isEnabled?.() ?? true)) {
          return [];
        }
        return suggestion.items({ query });
      },
      command: ({ editor, range, props }) => {
        const item = props as MentionSuggestionItem;
        const nodeAttrs =
          item.kind === "everyone"
            ? {
                id: EVERYONE_MENTION_ID,
                label: "everyone",
                mentionKind: "EVERYONE",
              }
            : {
                id: item.id,
                label: item.label,
                mentionKind: "USER",
              };
        editor
          .chain()
          .focus()
          .insertContentAt(range, [
            { type: "mention", attrs: nodeAttrs },
            { type: "text", text: " " },
          ])
          .run();
      },
      render: () => {
        let component: VueRenderer | null = null;

        return {
          onStart: (props: SuggestionProps<MentionSuggestionItem>) => {
            suggestion.onOpenChange?.(true);
            component = new VueRenderer(MentionSuggestionList as Component, {
              props: listProps(props),
              editor: props.editor,
            });
            mountSuggestion(component, props);
          },
          onUpdate: (props: SuggestionProps<MentionSuggestionItem>) => {
            component?.updateProps(listProps(props));
            mountSuggestion(component, props);
          },
          onKeyDown: (props: { event: KeyboardEvent }) => {
            if (props.event.key === "Escape") {
              teardownSuggestion(component);
              component = null;
              suggestion.onOpenChange?.(false);
              return true;
            }
            const ref = component?.ref as MentionListRef | null;
            return ref?.onKeyDown(props.event) ?? false;
          },
          onExit: () => {
            teardownSuggestion(component);
            component = null;
            suggestion.onOpenChange?.(false);
          },
        };
      },
    },
  });
}

function listProps(props: SuggestionProps<MentionSuggestionItem>): {
  items: MentionSuggestionItem[];
  loading: boolean;
  command: (item: MentionSuggestionItem) => void;
} {
  return {
    items: props.items,
    loading: props.loading,
    command: (item) => {
      props.command(item);
    },
  };
}

const MENTION_GAP_PX = 4;
const MENTION_VIEWPORT_PAD_PX = 8;

function mountSuggestion(
  component: VueRenderer | null,
  props: SuggestionProps<MentionSuggestionItem>,
): void {
  if (!component?.element || !props.clientRect) {
    return;
  }
  const el = component.element as HTMLElement;
  el.style.position = "fixed";
  el.style.zIndex = "40";
  if (!el.isConnected) {
    document.body.appendChild(el);
  }

  // Wait a frame so item content has laid out before measuring / flipping.
  requestAnimationFrame(() => {
    placeSuggestion(el, props.clientRect);
  });
}

function placeSuggestion(
  el: HTMLElement,
  clientRect: (() => DOMRect | null) | null | undefined,
): void {
  const rect = clientRect?.();
  if (!rect || !el.isConnected) {
    return;
  }

  const viewportHeight = window.innerHeight;
  const viewportWidth = window.innerWidth;
  const spaceBelow = viewportHeight - rect.bottom - MENTION_VIEWPORT_PAD_PX;
  const spaceAbove = rect.top - MENTION_VIEWPORT_PAD_PX;
  // Composer sits near the bottom; prefer opening upward when below is tight.
  const preferAbove = spaceBelow < spaceAbove;
  const available = Math.max(preferAbove ? spaceAbove : spaceBelow, 8 * 16);
  el.style.maxHeight = `${Math.min(available - MENTION_GAP_PX, 14 * 16)}px`;
  el.style.overflow = "auto";

  const popupHeight = el.offsetHeight;
  const popupWidth = el.offsetWidth;
  let top = preferAbove ? rect.top - popupHeight - MENTION_GAP_PX : rect.bottom + MENTION_GAP_PX;
  if (top < MENTION_VIEWPORT_PAD_PX) {
    top = MENTION_VIEWPORT_PAD_PX;
  }
  if (top + popupHeight > viewportHeight - MENTION_VIEWPORT_PAD_PX) {
    top = Math.max(MENTION_VIEWPORT_PAD_PX, viewportHeight - MENTION_VIEWPORT_PAD_PX - popupHeight);
  }

  let left = rect.left;
  if (left + popupWidth > viewportWidth - MENTION_VIEWPORT_PAD_PX) {
    left = Math.max(MENTION_VIEWPORT_PAD_PX, viewportWidth - MENTION_VIEWPORT_PAD_PX - popupWidth);
  }
  if (left < MENTION_VIEWPORT_PAD_PX) {
    left = MENTION_VIEWPORT_PAD_PX;
  }

  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
}

function teardownSuggestion(component: VueRenderer | null): void {
  component?.element?.remove();
  component?.destroy();
}
