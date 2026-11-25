import { serializeInlineToken } from "@abinest/contracts";
import Mention from "@tiptap/extension-mention";
import { PluginKey } from "@tiptap/pm/state";
import { type SuggestionProps } from "@tiptap/suggestion";
import { VueRenderer } from "@tiptap/vue-3";
import { type Component } from "vue";

import CommandSuggestionList from "@/components/rooms/CommandSuggestionList.vue";
import { mountSuggestion, teardownSuggestion } from "@/components/rooms/messageMention";

export interface CommandSuggestionItem {
  name: string;
  description: string | null;
}

interface CommandListRef {
  onKeyDown: (event: KeyboardEvent) => boolean;
}

interface CommandSuggestionApi {
  items: (props: { query: string }) => Promise<CommandSuggestionItem[]>;
  onOpenChange?: (open: boolean) => void;
  isEnabled?: () => boolean;
}

const COMMAND_TOKEN = /^<command:([A-Za-z0-9_-]{1,128})>/;
const COMMAND_TOKEN_START = /<command:/;

/** Inline atom for a leading `<command:name>`; the `/` suggestion only opens at the field start. */
export function createMessageCommand(api: CommandSuggestionApi) {
  return Mention.extend({
    name: "messageCommand",

    ...({
      markdownTokenizer: {
        name: "messageCommand",
        level: "inline",
        start(src: string) {
          return src.search(COMMAND_TOKEN_START);
        },
        tokenize(src: string) {
          const match = COMMAND_TOKEN.exec(src);
          if (!match) {
            return undefined;
          }
          const id = match[1] ?? "";
          return {
            type: "messageCommand",
            raw: match[0],
            attributes: { id, label: id },
          };
        },
      },
      parseMarkdown: (
        token: { attributes?: Record<string, string> },
        helpers: { createNode: (name: string, attrs: Record<string, unknown>) => unknown },
      ) => {
        const attrs = token.attributes ?? {};
        return helpers.createNode("messageCommand", {
          id: attrs.id ?? null,
          label: attrs.label ?? null,
          mentionSuggestionChar: "/",
        });
      },
      renderMarkdown: (node: { attrs?: Record<string, string | null> }) =>
        serializeInlineToken("command", node.attrs?.id ?? ""),
    } as Record<string, unknown>),
  }).configure({
    HTMLAttributes: { class: "message-command" },
    renderText: ({ node }) => `/${node.attrs.label ?? node.attrs.id ?? ""}`,
    suggestion: {
      char: "/",
      pluginKey: new PluginKey("messageCommand"),
      allowSpaces: false,
      // Only a `/` that starts an otherwise empty field can open the popover.
      allow: ({ range }) => (api.isEnabled?.() ?? true) && range.from === 1,
      items: async ({ query }) => {
        if (!(api.isEnabled?.() ?? true)) {
          return [];
        }
        return api.items({ query });
      },
      command: ({ editor, range, props }) => {
        const item = props as unknown as CommandSuggestionItem;
        editor
          .chain()
          .focus()
          .insertContentAt(range, [
            {
              type: "messageCommand",
              attrs: { id: item.name, label: item.name, mentionSuggestionChar: "/" },
            },
            { type: "text", text: " " },
          ])
          .run();
      },
      render: () => {
        let component: VueRenderer | null = null;
        return {
          onStart: (props: SuggestionProps<CommandSuggestionItem>) => {
            api.onOpenChange?.(true);
            component = new VueRenderer(CommandSuggestionList as Component, {
              props: listProps(props),
              editor: props.editor,
            });
            mountSuggestion(component, props);
          },
          onUpdate: (props: SuggestionProps<CommandSuggestionItem>) => {
            component?.updateProps(listProps(props));
            mountSuggestion(component, props);
          },
          onKeyDown: (props: { event: KeyboardEvent }) => {
            if (props.event.key === "Escape") {
              teardownSuggestion(component);
              component = null;
              api.onOpenChange?.(false);
              return true;
            }
            const ref = component?.ref as CommandListRef | null;
            return ref?.onKeyDown(props.event) ?? false;
          },
          onExit: () => {
            teardownSuggestion(component);
            component = null;
            api.onOpenChange?.(false);
          },
        };
      },
    },
  });
}

function listProps(props: SuggestionProps<CommandSuggestionItem>): {
  items: CommandSuggestionItem[];
  loading: boolean;
  command: (item: CommandSuggestionItem) => void;
} {
  return {
    items: props.items,
    loading: props.loading,
    command: (item) => {
      props.command(item);
    },
  };
}
