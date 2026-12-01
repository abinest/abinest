<script setup lang="ts">
import {
  BoldIcon,
  CodeIcon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  ListOrderedIcon,
  Maximize2Icon,
  Minimize2Icon,
  PaperclipIcon,
  SquareCodeIcon,
  UploadIcon,
} from "@lucide/vue";
import { useQueryClient } from "@tanstack/vue-query";
import { CodeBlockLowlight } from "@tiptap/extension-code-block-lowlight";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import { Markdown } from "@tiptap/markdown";
import { TextSelection } from "@tiptap/pm/state";
import StarterKit from "@tiptap/starter-kit";
import { EditorContent, useEditor, VueNodeViewRenderer } from "@tiptap/vue-3";
import { NButton, NFlex, NIcon, NInput, NPopover, NText } from "naive-ui";
import { computed, ref, watch, type Component } from "vue";
import { useI18n } from "vue-i18n";

import { queryKeys } from "@/api/query-keys";
import { roomsApi } from "@/api/rooms.api";
import CodeBlockView from "@/components/rooms/CodeBlockView.vue";
import { messageLowlight } from "@/components/rooms/codeHighlight";
import {
  type CommandSuggestionItem,
  createMessageCommand,
} from "@/components/rooms/messageCommand";
import {
  createMessageMention,
  EVERYONE_MENTION_ID,
  type MentionSuggestionItem,
} from "@/components/rooms/messageMention";
import {
  createMessagePluginEmbed,
  isEmbedTokenId,
  PLUGIN_EMBED_NODE,
} from "@/components/rooms/messagePluginEmbed";
import { isAllowedMessageLink } from "@/components/rooms/renderMessageMarkdown";

/** One host-drawn control for a plugin composer action. */
export interface ComposerActionControl {
  key: string;
  /** Already translated; used as tooltip and accessible name. */
  label: string;
  icon: Component;
}

const props = withDefaults(
  defineProps<{
    density: "compact" | "thread";
    roomId: string;
    disabled?: boolean;
    /** When false, `@` stays ordinary text (private-room composers). */
    mentionsEnabled?: boolean;
    /** When false, `/` stays ordinary text (private rooms, edit mode, thread forms). */
    commandsEnabled?: boolean;
    /** userId → label map used when parsing stored `<mention:id>` tokens into the editor. */
    mentionLabels?: Readonly<Record<string, string>>;
    /** When false, file paste and drop stay swallowed and no attach control is shown. */
    attachmentsEnabled?: boolean;
    /** Native file picker filter; omitted, the picker offers every file. */
    accept?: string;
    /** Plugin action controls, shown after the attach control. Empty renders nothing extra. */
    actions?: readonly ComposerActionControl[];
    /** embedId → kind map used when parsing stored `<plugin:id>` tokens into the editor. */
    embedKinds?: Readonly<Record<string, string>>;
  }>(),
  {
    disabled: false,
    mentionsEnabled: true,
    commandsEnabled: false,
    mentionLabels: () => ({}),
    attachmentsEnabled: false,
    accept: undefined,
    actions: () => [],
    embedKinds: () => ({}),
  },
);

const emit = defineEmits<{
  submit: [];
  escape: [];
  files: [files: File[]];
  action: [key: string];
}>();

defineSlots<{
  context(): unknown;
  header(): unknown;
  rail(): unknown;
  actions(props: { expanded: boolean }): unknown;
}>();

const COMMAND_LIST_STALE_MS = 60_000;

const model = defineModel<string>({ required: true });

const messageCodeBlock = CodeBlockLowlight.extend({
  addNodeView() {
    return VueNodeViewRenderer(CodeBlockView);
  },
}).configure({
  lowlight: messageLowlight,
});

const { t } = useI18n();
const queryClient = useQueryClient();
const revision = ref(0);
const linkDraft = ref("");
const linkMenuOpen = ref(false);
const mentionMenuOpen = ref(false);
const commandMenuOpen = ref(false);
const dockFocused = ref(false);
const expanded = ref(false);
const savedSelection = ref<{ from: number; to: number } | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
const fileDragOver = ref(false);

const canExpand = computed(() => props.density === "compact");
const activeDensity = computed<"compact" | "thread">(() =>
  canExpand.value && expanded.value ? "thread" : props.density,
);

let syncing = false;
// False until the member has put a caret in the editor; before that, inserts go to the end.
let caretKnown = false;

const messageMention = createMessageMention({
  onOpenChange: (open) => {
    mentionMenuOpen.value = open;
  },
  isEnabled: () => props.mentionsEnabled,
  items: async ({ query }) => loadMentionItems(query),
  resolveLabel: (userId) => props.mentionLabels[userId],
});

const messagePluginEmbed = createMessagePluginEmbed({
  resolveKind: (embedId) => props.embedKinds[embedId],
});

const messageCommand = createMessageCommand({
  onOpenChange: (open) => {
    commandMenuOpen.value = open;
  },
  isEnabled: () => props.commandsEnabled,
  items: async ({ query }) => loadCommandItems(query),
});

const editor = useEditor({
  content: model.value,
  contentType: "markdown",
  editable: !props.disabled,
  extensions: [
    StarterKit.configure({
      heading: false,
      strike: false,
      blockquote: false,
      horizontalRule: false,
      underline: false,
      link: false,
      codeBlock: false,
    }),
    messageCodeBlock,
    Link.configure({
      openOnClick: false,
      autolink: true,
      linkOnPaste: true,
      defaultProtocol: "https",
      protocols: ["http", "https", "mailto"],
      isAllowedUri: (url) => isAllowedMessageLink(url),
    }),
    messageMention,
    messageCommand,
    messagePluginEmbed,
    Placeholder.configure({
      placeholder: () => t("rooms.body"),
    }),
    Markdown,
  ],
  editorProps: {
    attributes: {
      "aria-label": t("rooms.body"),
    },
    handleKeyDown(_view, event) {
      return onEditorKeyDown(event);
    },
    handlePaste(_view, event) {
      return onFilePaste(event);
    },
    handleDrop(_view, event) {
      return onFileDrop(event);
    },
  },
  onTransaction: () => {
    revision.value += 1;
  },
  onSelectionUpdate: () => {
    revision.value += 1;
  },
  onFocus: () => {
    caretKnown = true;
  },
  onUpdate: ({ editor: instance }) => {
    if (syncing) {
      return;
    }
    const next = instance.getMarkdown();
    if (next !== model.value) {
      model.value = next;
    }
  },
});

const linkActive = computed(() => {
  const _tick = revision.value;
  return _tick >= 0 && (editor.value?.isActive("link") ?? false);
});

const dockActive = computed(() => dockFocused.value || linkMenuOpen.value);

const formatActions = computed(() => {
  const _tick = revision.value;
  const instance = _tick >= 0 ? editor.value : null;
  return [
    {
      id: "bold",
      label: "rooms.bold" as const,
      icon: BoldIcon satisfies Component,
      active: instance?.isActive("bold") ?? false,
      run: () => instance?.chain().focus().toggleBold().run(),
    },
    {
      id: "italic",
      label: "rooms.italic" as const,
      icon: ItalicIcon satisfies Component,
      active: instance?.isActive("italic") ?? false,
      run: () => instance?.chain().focus().toggleItalic().run(),
    },
    {
      id: "inlineCode",
      label: "rooms.inlineCode" as const,
      icon: CodeIcon satisfies Component,
      active: instance?.isActive("code") ?? false,
      run: () => instance?.chain().focus().toggleCode().run(),
    },
    {
      id: "codeBlock",
      label: "rooms.codeBlock" as const,
      icon: SquareCodeIcon satisfies Component,
      active: instance?.isActive("codeBlock") ?? false,
      run: () => instance?.chain().focus().toggleCodeBlock().run(),
    },
    {
      id: "bulletList",
      label: "rooms.bulletList" as const,
      icon: ListIcon satisfies Component,
      active: instance?.isActive("bulletList") ?? false,
      run: () => instance?.chain().focus().toggleBulletList().run(),
    },
    {
      id: "orderedList",
      label: "rooms.orderedList" as const,
      icon: ListOrderedIcon satisfies Component,
      active: instance?.isActive("orderedList") ?? false,
      run: () => instance?.chain().focus().toggleOrderedList().run(),
    },
  ];
});

function applyMarkdown(value: string): void {
  const instance = editor.value;
  if (!instance) {
    return;
  }
  if (value.trim().length === 0) {
    if (instance.isEmpty) {
      return;
    }
    syncing = true;
    instance.commands.clearContent(true);
    syncing = false;
    return;
  }
  syncing = true;
  instance.commands.setContent(value, { contentType: "markdown" });
  syncing = false;
}

watch(model, (value) => {
  if (value.length === 0) {
    expanded.value = false;
  }
  const instance = editor.value;
  if (!instance) {
    return;
  }
  if (value.trim().length === 0) {
    applyMarkdown(value);
    return;
  }
  if (instance.getMarkdown() === value) {
    return;
  }
  applyMarkdown(value);
});

watch(
  () => props.mentionLabels,
  (labels) => {
    const instance = editor.value;
    if (!instance || model.value.trim().length === 0 || Object.keys(labels).length === 0) {
      return;
    }
    let needsRelabel = false;
    instance.state.doc.descendants((node) => {
      if (needsRelabel || node.type.name !== "mention") {
        return;
      }
      if (node.attrs.mentionKind === "EVERYONE") {
        return;
      }
      const id = typeof node.attrs.id === "string" ? node.attrs.id : "";
      const expected = labels[id];
      if (expected && node.attrs.label !== expected) {
        needsRelabel = true;
      }
    });
    applyMarkdown(model.value);
  },
);

watch(
  () => props.embedKinds,
  (kinds) => {
    const instance = editor.value;
    if (!instance || model.value.trim().length === 0) {
      return;
    }
    const stale = { relabel: false };
    instance.state.doc.descendants((node) => {
      if (stale.relabel || node.type.name !== PLUGIN_EMBED_NODE) {
        return;
      }
      const id = typeof node.attrs.id === "string" ? node.attrs.id : "";
      const expected = kinds[id];
      if (expected && node.attrs.kind !== expected) {
        stale.relabel = true;
      }
    });
    if (stale.relabel) {
      applyMarkdown(model.value);
    }
  },
);

watch(
  () => props.disabled,
  (disabled) => {
    editor.value?.setEditable(!disabled);
  },
);

/**
 * Puts a plugin card chip at the caret, or at the end of the draft while the member has not
 * focused the editor. Returns false when nothing was inserted.
 */
function insertPluginEmbed(embedId: string): boolean {
  const instance = editor.value;
  if (!instance || props.disabled || !isEmbedTokenId(embedId)) {
    return false;
  }
  const chain = instance.chain();
  if (caretKnown) {
    chain.focus();
  } else {
    chain.focus("end");
  }
  const kind = props.embedKinds[embedId] ?? null;
  return chain
    .command(({ tr, state }) => {
      const chip = state.schema.nodes[PLUGIN_EMBED_NODE]?.create({ id: embedId, kind });
      if (!chip) {
        return false;
      }
      // Built as nodes rather than JSON content: `insertContent` drops a lone-space text node.
      const space = state.schema.text(" ");
      const { from: start, to } = tr.selection;
      const before = start > 1 ? tr.doc.textBetween(start - 1, start, "\n", "\uFFFC") : "";
      const needsSpace = before.length > 0 && !/\s/.test(before);
      const nodes = [...(needsSpace ? [space] : []), chip, space];
      tr.replaceWith(start, to, nodes);
      const end = start + nodes.reduce((size, node) => size + node.nodeSize, 0);
      tr.setSelection(TextSelection.near(tr.doc.resolve(end)));
      return true;
    })
    .run();
}

defineExpose({ insertPluginEmbed });

watch(
  () => props.density,
  () => {
    expanded.value = false;
  },
);

function everyoneItem(): MentionSuggestionItem {
  return {
    kind: "everyone",
    id: EVERYONE_MENTION_ID,
    label: "everyone",
  };
}

function shouldShowEveryone(query: string): boolean {
  const q = query.trim().toLowerCase();
  return (
    q.length === 0 ||
    "everyone".startsWith(q) ||
    t("rooms.mentionEveryone").toLowerCase().includes(q)
  );
}

async function loadMentionItems(query: string): Promise<MentionSuggestionItem[]> {
  if (!props.mentionsEnabled) {
    return [];
  }
  const everyone = shouldShowEveryone(query) ? [everyoneItem()] : [];
  if (!props.roomId) {
    return everyone;
  }
  try {
    const page = await roomsApi.mentionSearch(props.roomId, query);
    const users: MentionSuggestionItem[] = page.users.map((user) => {
      const name = user.name?.trim() ?? null;
      return {
        kind: "user" as const,
        id: user.id,
        label: name && name.length > 0 ? name : user.email,
        name,
        email: user.email,
        avatarUpdatedAt: user.avatarUpdatedAt,
      };
    });
    return [...everyone, ...users];
  } catch {
    return everyone;
  }
}

async function loadCommandItems(query: string): Promise<CommandSuggestionItem[]> {
  if (!props.commandsEnabled || !props.roomId) {
    return [];
  }
  const roomId = props.roomId;
  try {
    // The list is tiny and rarely changes: fetch it onc`e per room and filter here, so opening
    // the popover or typing after `/` does not hit the API again within the stale window.
    const page = await queryClient.query({
      queryKey: queryKeys.commands.room(roomId),
      queryFn: () => roomsApi.commandSearch(roomId),
      staleTime: COMMAND_LIST_STALE_MS,
    });
    const prefix = query.trim().toLowerCase();
    return page.commands.filter((command) => command.name.startsWith(prefix));
  } catch {
    return [];
  }
}

function onEditorKeyDown(event: KeyboardEvent): boolean {
  if (mentionMenuOpen.value || commandMenuOpen.value) {
    return false;
  }
  if (event.key === "Escape") {
    emit("escape");
    return true;
  }
  if (event.key !== "Enter" || props.disabled) {
    return false;
  }
  const instance = editor.value;
  if (!instance) {
    return false;
  }
  if (event.shiftKey) {
    event.preventDefault();
    if (instance.isActive("codeBlock")) {
      instance.commands.command(({ tr }) => {
        tr.insertText("\n");
        return true;
      });
      return true;
    }
    instance.commands.splitBlock();
    return true;
  }
  if (instance.isActive("codeBlock") || activeDensity.value === "thread") {
    return false;
  }
  event.preventDefault();
  emit("submit");
  return true;
}

function emitChosenFiles(files: File[]): void {
  if (!props.attachmentsEnabled || files.length === 0) {
    return;
  }
  emit("files", files);
}

function onFilePaste(event: ClipboardEvent): boolean {
  const files = event.clipboardData?.files;
  if (!files || files.length === 0) {
    return false;
  }
  const text = event.clipboardData.getData("text/plain");
  if (text.trim().length > 0) {
    return false;
  }
  event.preventDefault();
  emitChosenFiles([...files]);
  return true;
}

function transferHasFiles(transfer: DataTransfer): boolean {
  const list = Array.from(transfer.types);
  if (
    list.includes("Files") ||
    list.includes("application/x-moz-file") ||
    list.includes("public.file-url")
  ) {
    return true;
  }
  for (const item of transfer.items) {
    if (item.kind === "file") {
      return true;
    }
  }
  return transfer.files.length > 0;
}

function isFileDrag(event: DragEvent): boolean {
  const transfer = event.dataTransfer;
  return transfer != null && transferHasFiles(transfer);
}

function canAcceptFileDrag(event: DragEvent): boolean {
  return !props.disabled && props.attachmentsEnabled && isFileDrag(event);
}

function clearFileDrag(): void {
  fileDragOver.value = false;
}

function isInsideDock(event: DragEvent, root: EventTarget | null): boolean {
  if (!(root instanceof Element)) {
    return false;
  }
  const next = event.relatedTarget;
  if (next instanceof Node && root.contains(next)) {
    return true;
  }
  const bounds = root.getBoundingClientRect();
  const x = event.clientX;
  const y = event.clientY;
  return x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;
}

watch(
  () => [props.disabled, props.attachmentsEnabled] as const,
  () => {
    if (props.disabled || !props.attachmentsEnabled) {
      clearFileDrag();
    }
  },
);

function onFileDrop(event: DragEvent): boolean {
  const files = event.dataTransfer?.files;
  if (!files || files.length === 0) {
    return false;
  }
  event.preventDefault();
  return true;
}

function onDockDragEnter(event: DragEvent): void {
  if (!canAcceptFileDrag(event)) {
    return;
  }
  event.preventDefault();
  fileDragOver.value = true;
}

function onDockDragOver(event: DragEvent): void {
  if (!canAcceptFileDrag(event)) {
    return;
  }
  event.preventDefault();
  const transfer = event.dataTransfer;
  if (transfer) {
    transfer.dropEffect = "copy";
  }
}

function onDockDragLeave(event: DragEvent): void {
  if (isInsideDock(event, event.currentTarget)) {
    return;
  }
  clearFileDrag();
}

function onDockDrop(event: DragEvent): void {
  clearFileDrag();
  if (!isFileDrag(event)) {
    return;
  }
  event.preventDefault();
  if (props.disabled || !props.attachmentsEnabled) {
    return;
  }
  const files = event.dataTransfer?.files;
  if (!files || files.length === 0) {
    return;
  }
  emitChosenFiles([...files]);
}

function onAction(key: string): void {
  if (!props.disabled) {
    emit("action", key);
  }
}

function openFilePicker(): void {
  if (props.disabled || !props.attachmentsEnabled) {
    return;
  }
  fileInput.value?.click();
}

function onPicked(event: Event): void {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) {
    return;
  }
  const files = input.files ? [...input.files] : [];
  input.value = "";
  emitChosenFiles(files);
}

function onDockFocusIn(): void {
  dockFocused.value = true;
}

function onDockFocusOut(event: FocusEvent): void {
  const root = event.currentTarget;
  const next = event.relatedTarget;
  if (!(root instanceof Node)) {
    return;
  }
  if (next instanceof Node && root.contains(next)) {
    return;
  }
  dockFocused.value = false;
}

function onLinkMenuShow(open: boolean): void {
  linkMenuOpen.value = open;
}

function rememberSelection(): void {
  const instance = editor.value;
  if (!instance) {
    savedSelection.value = null;
    return;
  }
  const { from, to } = instance.state.selection;
  savedSelection.value = { from, to };
  const href: unknown = instance.getAttributes("link").href;
  linkDraft.value = typeof href === "string" ? href : "";
}

function applyLink(): void {
  const instance = editor.value;
  const url = linkDraft.value.trim();
  if (!instance || !isAllowedMessageLink(url)) {
    return;
  }
  const chain = instance.chain().focus();
  const range = savedSelection.value;
  if (range) {
    chain.setTextSelection(range);
  }
  chain.extendMarkRange("link").setLink({ href: url }).run();
}

function removeLink(): void {
  const instance = editor.value;
  if (!instance) {
    return;
  }
  const chain = instance.chain().focus();
  const range = savedSelection.value;
  if (range) {
    chain.setTextSelection(range);
  }
  chain.unsetLink().run();
  linkDraft.value = "";
}

function buttonType(active: boolean): "primary" | "default" {
  return active ? "primary" : "default";
}

function toggleExpanded(): void {
  if (!canExpand.value || props.disabled) {
    return;
  }
  expanded.value = !expanded.value;
  editor.value?.commands.focus();
}
</script>

<template>
  <div
    class="rich-message-field"
    :class="{
      'rich-message-field--disabled': disabled,
      'rich-message-field--compact': activeDensity === 'compact',
      'rich-message-field--thread': activeDensity === 'thread',
      'rich-message-field--focused': dockActive,
      'rich-message-field--drop': fileDragOver,
    }"
    @focusin="onDockFocusIn"
    @focusout="onDockFocusOut"
    @dragenter.capture="onDockDragEnter"
    @dragover.capture="onDockDragOver"
    @dragleave.capture="onDockDragLeave"
    @drop.capture="onDockDrop"
  >
    <div v-if="$slots.context" class="rich-message-context">
      <slot name="context" />
    </div>
    <div v-if="$slots.header" class="rich-message-header">
      <slot name="header" />
    </div>
    <div v-if="$slots.rail" class="rich-message-rail">
      <slot name="rail" />
    </div>
    <EditorContent class="rich-message-editor" :editor="editor" />
    <div class="rich-message-toolbar">
      <div class="rich-message-formats">
        <NButton
          v-for="action in formatActions"
          :key="action.id"
          quaternary
          circle
          size="tiny"
          :type="buttonType(action.active)"
          :disabled="disabled"
          :aria-label="t(action.label)"
          :aria-pressed="action.active"
          @mousedown.prevent="action.run()"
        >
          <component :is="action.icon" :size="14" />
        </NButton>
        <NPopover trigger="click" placement="top-start" @update:show="onLinkMenuShow">
          <template #trigger>
            <NButton
              quaternary
              circle
              size="tiny"
              :type="buttonType(linkActive)"
              :disabled="disabled"
              :aria-label="t('rooms.link')"
              :aria-pressed="linkActive"
              @mousedown.prevent="rememberSelection"
            >
              <LinkIcon :size="14" />
            </NButton>
          </template>
          <NFlex class="rich-message-link" vertical :size="8">
            <NInput
              v-model:value="linkDraft"
              size="small"
              :placeholder="t('rooms.linkUrl')"
              @keydown.enter.prevent="applyLink"
            />
            <NFlex :size="8">
              <NButton size="tiny" type="primary" @mousedown.prevent="applyLink">
                {{ t("rooms.link") }}
              </NButton>
              <NButton size="tiny" quaternary @mousedown.prevent="removeLink">
                {{ t("rooms.removeLink") }}
              </NButton>
            </NFlex>
          </NFlex>
        </NPopover>
        <NButton
          v-if="attachmentsEnabled"
          quaternary
          circle
          size="tiny"
          :disabled="disabled"
          :aria-label="t('rooms.attach')"
          @mousedown.prevent="openFilePicker"
        >
          <PaperclipIcon :size="14" />
        </NButton>
        <input
          v-if="attachmentsEnabled"
          ref="fileInput"
          class="rich-message-file-input"
          type="file"
          multiple
          :accept="accept"
          :disabled="disabled"
          tabindex="-1"
          @change="onPicked"
        />
        <NButton
          v-for="action in actions"
          :key="action.key"
          class="rich-message-plugin-action"
          quaternary
          circle
          size="tiny"
          :disabled="disabled"
          :aria-label="action.label"
          :title="action.label"
          @mousedown.prevent
          @click="onAction(action.key)"
        >
          <component :is="action.icon" :size="14" />
        </NButton>
      </div>
      <div class="rich-message-actions">
        <NButton
          v-if="canExpand"
          quaternary
          circle
          size="tiny"
          :type="buttonType(expanded)"
          :disabled="disabled"
          :aria-label="t(expanded ? 'rooms.collapseEditor' : 'rooms.expandEditor')"
          :aria-pressed="expanded"
          @mousedown.prevent="toggleExpanded"
        >
          <Minimize2Icon v-if="expanded" :size="14" />
          <Maximize2Icon v-else :size="14" />
        </NButton>
        <slot name="actions" :expanded="expanded" />
      </div>
    </div>
    <div
      class="rich-message-drop"
      :class="{ 'rich-message-drop--active': fileDragOver }"
      :aria-hidden="fileDragOver ? undefined : 'true'"
      :role="fileDragOver ? 'status' : undefined"
    >
      <NIcon class="rich-message-drop-icon" :size="20" :component="UploadIcon" />
      <NText class="rich-message-drop-copy">{{ t("rooms.dropToAttach") }}</NText>
    </div>
  </div>
</template>

<style scoped>
.rich-message-field {
  position: relative;
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, currentColor 18%, transparent);
  border-radius: 8px;
  color: inherit;
  background: transparent;
  transition: border-color 160ms ease;
}

.rich-message-field--focused,
.rich-message-field--drop {
  border-color: color-mix(in srgb, var(--primary-color) 35%, transparent);
}

.rich-message-field--disabled {
  opacity: 0.6;
}

.rich-message-context,
.rich-message-header {
  min-width: 0;
  border-bottom: 1px solid color-mix(in srgb, currentColor 12%, transparent);
}

.rich-message-rail {
  min-width: 0;
  padding: 8px 12px 0;
}

.rich-message-file-input {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.rich-message-editor {
  width: 100%;
  min-width: 0;
}

.rich-message-editor :deep(.ProseMirror) {
  outline: none;
  min-height: 1.5rem;
  padding: 8px 12px;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  caret-color: var(--primary-color);
  scrollbar-width: thin;
  transition: min-height 160ms ease;
}

.rich-message-field--compact .rich-message-editor :deep(.ProseMirror) {
  max-height: 12rem;
  overflow: auto;
}

.rich-message-field--thread .rich-message-editor :deep(.ProseMirror) {
  min-height: 4.5rem;
  max-height: 16rem;
  overflow: auto;
}

.rich-message-editor :deep(.ProseMirror p) {
  margin: 0;
}

.rich-message-editor :deep(.ProseMirror ul),
.rich-message-editor :deep(.ProseMirror ol) {
  margin: 0;
  padding-left: 1.25rem;
}

.rich-message-editor :deep(.ProseMirror pre) {
  margin: 0;
  overflow: auto;
  background: transparent;
}

.rich-message-editor :deep(.ProseMirror ::selection) {
  background: color-mix(in srgb, var(--primary-color) 28%, transparent);
}

.rich-message-editor :deep(.ProseMirror p.is-editor-empty:first-child::before) {
  color: color-mix(in srgb, currentColor 45%, transparent);
  content: attr(data-placeholder);
  float: left;
  height: 0;
  pointer-events: none;
}

.rich-message-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  min-height: 28px;
  padding: 2px 8px;
  border-top: 1px solid color-mix(in srgb, currentColor 12%, transparent);
}

.rich-message-formats {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 1px;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
}

.rich-message-formats::-webkit-scrollbar {
  display: none;
}

.rich-message-actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
}

@container (max-width: 420px) {
  .rich-message-actions :slotted(.message-composer-hint) {
    display: none;
  }
}

.rich-message-link {
  min-width: 180px;
}

.rich-message-drop {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: inherit;
  pointer-events: none;
  background: color-mix(in srgb, var(--primary-color) 22%, transparent);
  color: var(--primary-color);
  opacity: 0;
  visibility: hidden;
  transition:
    opacity 160ms ease,
    visibility 160ms ease;
}

.rich-message-drop--active {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
}

.rich-message-drop-icon {
  flex-shrink: 0;
}

.rich-message-drop-copy {
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 14px;
  font-weight: 500;
  line-height: 1.3;
  white-space: nowrap;
}

.rich-message-editor :deep(.message-plugin-embed),
.rich-message-editor :deep(.message-mention) {
  padding: 0 0.2em;
  border-radius: 4px;
  background: color-mix(in srgb, currentColor 12%, transparent);
  font-weight: 600;
}
</style>
