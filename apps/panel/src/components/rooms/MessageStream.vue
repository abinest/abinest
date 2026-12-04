<script setup lang="ts">
import {
  type Message,
  type MessageEmbed,
  type MessageMentionView,
  messagePreview,
  type MessageReplyTo,
  type MessageSystemEvent,
  type RoomKind,
} from "@abinest/contracts";
import { PencilIcon, ReplyIcon } from "@lucide/vue";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { NButton, NFlex, NText } from "naive-ui";
import { computed, nextTick, ref, toRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import { messagesApi } from "@/api/messages.api";
import { queryKeys } from "@/api/query-keys";
import PersonHotspot from "@/components/person/PersonHotspot.vue";
import PresenceIndicator from "@/components/presence/PresenceIndicator.vue";
import { formatMessageTime } from "@/components/rooms/format-message-time";
import MessageAttachments from "@/components/rooms/MessageAttachments.vue";
import MessageBody from "@/components/rooms/MessageBody.vue";
import MessageComposer from "@/components/rooms/MessageComposer.vue";
import MessageDeliveryMark from "@/components/rooms/MessageDeliveryMark.vue";
import MessagePermalinkTime from "@/components/rooms/MessagePermalinkTime.vue";
import MessageQuoteBar from "@/components/rooms/MessageQuoteBar.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import RoomPendingState from "@/components/rooms/RoomPendingState.vue";
import SystemMessageRow from "@/components/rooms/SystemMessageRow.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { applyMessageUpdated, useActiveRoomMarkRead } from "@/composables/useRealtimeRooms";
import { type OutboxFileRef, toOutboxFileRef } from "@/lib/outbox-files";
import { useAuthStore } from "@/stores/auth.store";
import { useOutboxStore } from "@/stores/outbox.store";

const props = withDefaults(
  defineProps<{
    roomId: string;
    readOnly?: boolean;
    focusMessageId?: string | null;
    mentionsEnabled?: boolean;
    commandsEnabled?: boolean;
    roomKind?: RoomKind | null;
  }>(),
  {
    readOnly: false,
    focusMessageId: null,
    mentionsEnabled: true,
    commandsEnabled: false,
    roomKind: null,
  },
);

const AROUND_PAGE = 10;

const roomId = toRef(props, "roomId");
const { t, locale } = useI18n();
const router = useRouter();
const queryClient = useQueryClient();
const auth = useAuthStore();
const outbox = useOutboxStore();
const { messageFor } = useErrorMessage();

const body = ref("");
const editingId = ref<string | null>(null);
const editingPreview = ref<string | null>(null);
const editingHasAttachments = ref(false);
const editBody = ref("");
const editMentionLabels = ref<Record<string, string>>({});
const editEmbedKinds = ref<Record<string, string>>({});
const stashBody = ref("");
const editError = ref<string | null>(null);
const quoteTarget = ref<{
  id: string;
  authorLabel: string;
  bodyPreview: string;
} | null>(null);
const scroller = ref<HTMLElement | null>(null);
const pinToBottom = ref(true);
const scrolledFocusId = ref<string | null>(null);

const callerId = computed(() => auth.user?.id ?? null);
const composerBody = computed({
  get: () => (editingId.value ? editBody.value : body.value),
  set: (value: string) => {
    if (editingId.value) {
      editBody.value = value;
      return;
    }
    body.value = value;
  },
});
const quoteAuthorLabel = computed(() =>
  editingId.value ? null : (quoteTarget.value?.authorLabel ?? null),
);
const quotePreview = computed(() =>
  editingId.value ? null : (quoteTarget.value?.bodyPreview ?? null),
);

const saveEdit = useMutation({
  mutationFn: (input: { id: string; body: string }) =>
    messagesApi.update(input.id, { body: input.body }),
  onSuccess: (message) => {
    editError.value = null;
    applyMessageUpdated(queryClient, message);
    leaveEdit(true);
  },
  onError: (error: unknown) => {
    editError.value = messageFor(error);
  },
});

const focusId = computed(() => props.focusMessageId);
const focused = computed(() => focusId.value != null && focusId.value.length > 0);

const messagesQuery = useInfiniteQuery({
  queryKey: computed(() => queryKeys.rooms.messages(roomId.value)),
  queryFn: ({ pageParam }) =>
    messagesApi.list(roomId.value, {
      limit: 50,
      cursor: pageParam,
      sort: "createdAt:desc",
    }),
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
});

const streamOrdered = computed(() => {
  const pages = messagesQuery.data.value?.pages ?? [];
  return [...pages].reverse().flatMap((page) => [...page.data].reverse());
});

/** Focused id already present in the loaded newest-page stream — scroll only, no around fetch. */
const focusInStream = computed(
  () =>
    focused.value &&
    messagesQuery.isSuccess.value &&
    streamOrdered.value.some((item) => item.id === focusId.value),
);

/** Permalink target is outside the loaded stream — open the around window. */
const useAroundFocus = computed(
  () => focused.value && messagesQuery.isSuccess.value && !focusInStream.value,
);

const targetQuery = useQuery({
  queryKey: computed(() => queryKeys.messages.detail(focusId.value ?? "")),
  queryFn: () => messagesApi.get(focusId.value ?? ""),
  enabled: useAroundFocus,
});

const olderQuery = useInfiniteQuery({
  queryKey: computed(() => queryKeys.messages.older(roomId.value, focusId.value ?? "")),
  queryFn: ({ pageParam }) =>
    messagesApi.list(roomId.value, {
      limit: AROUND_PAGE,
      cursor: pageParam ?? focusId.value ?? undefined,
      sort: "createdAt:desc",
    }),
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  enabled: useAroundFocus,
});

const newerQuery = useInfiniteQuery({
  queryKey: computed(() => queryKeys.messages.newer(roomId.value, focusId.value ?? "")),
  queryFn: ({ pageParam }) =>
    messagesApi.list(roomId.value, {
      limit: AROUND_PAGE,
      cursor: pageParam ?? focusId.value ?? undefined,
      sort: "createdAt:asc",
    }),
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  enabled: useAroundFocus,
});

const olderOrdered = computed(() => {
  const pages = olderQuery.data.value?.pages ?? [];
  return [...pages].reverse().flatMap((page) => [...page.data].reverse());
});

const newerOrdered = computed(() => {
  const pages = newerQuery.data.value?.pages ?? [];
  return pages.flatMap((page) => page.data);
});

const pinnedMessage = computed(() =>
  useAroundFocus.value ? (targetQuery.data.value ?? null) : null,
);

const aroundOrdered = computed(() => {
  if (!useAroundFocus.value) {
    return streamOrdered.value;
  }
  const seen = new Set<string>();
  const items: Message[] = [];
  for (const item of olderOrdered.value) {
    if (seen.has(item.id)) {
      continue;
    }
    seen.add(item.id);
    items.push(item);
  }
  const pinned = pinnedMessage.value;
  if (pinned && !seen.has(pinned.id)) {
    seen.add(pinned.id);
    items.push(pinned);
  }
  for (const item of newerOrdered.value) {
    if (seen.has(item.id)) {
      continue;
    }
    seen.add(item.id);
    items.push(item);
  }
  return items;
});

const aroundMaxSequence = computed(() => {
  let max = 0;
  for (const item of aroundOrdered.value) {
    max = Math.max(max, item.sequence);
  }
  return max;
});

const liveOrdered = computed(() => {
  if (!useAroundFocus.value) {
    return [] as Message[];
  }
  const aroundIds = new Set(aroundOrdered.value.map((item) => item.id));
  const minLive = aroundMaxSequence.value;
  return streamOrdered.value.filter((item) => !aroundIds.has(item.id) && item.sequence > minLive);
});

const liveMinSequence = computed(() => {
  const first = liveOrdered.value[0];
  return first?.sequence ?? null;
});

const aroundReady = computed(() => {
  if (!useAroundFocus.value) {
    return messagesQuery.isSuccess.value;
  }
  return (
    targetQuery.isSuccess.value &&
    olderQuery.isSuccess.value &&
    newerQuery.isSuccess.value &&
    messagesQuery.isSuccess.value
  );
});

const pagePending = computed(() => {
  if (!useAroundFocus.value) {
    return messagesQuery.isPending.value;
  }
  return (
    targetQuery.isPending.value ||
    olderQuery.isPending.value ||
    newerQuery.isPending.value ||
    messagesQuery.isPending.value
  );
});

const pageError = computed(() => {
  if (messagesQuery.isError.value) {
    return messagesQuery.error.value;
  }
  if (!useAroundFocus.value) {
    return null;
  }
  if (targetQuery.isError.value) {
    return targetQuery.error.value;
  }
  if (olderQuery.isError.value) {
    return olderQuery.error.value;
  }
  if (newerQuery.isError.value) {
    return newerQuery.error.value;
  }
  return null;
});

const hasOlder = computed(() =>
  useAroundFocus.value
    ? olderQuery.hasNextPage.value === true
    : messagesQuery.hasNextPage.value === true,
);

const olderLoading = computed(() =>
  useAroundFocus.value
    ? olderQuery.isFetchingNextPage.value
    : messagesQuery.isFetchingNextPage.value,
);

const hasNewer = computed(() => {
  if (!useAroundFocus.value || newerQuery.hasNextPage.value !== true) {
    return false;
  }
  const liveMin = liveMinSequence.value;
  if (liveMin == null) {
    return false;
  }
  return aroundMaxSequence.value + 1 < liveMin;
});

const highestSequence = computed(() => {
  let max = aroundMaxSequence.value;
  for (const item of liveOrdered.value) {
    max = Math.max(max, item.sequence);
  }
  return max;
});

useActiveRoomMarkRead(
  () => roomId.value,
  () => highestSequence.value,
);

const acknowledged = computed(() => new Set(outbox.acknowledgedIds));

interface StreamQuote {
  id: string;
  authorLabel: string;
  bodyPreview: string;
}

interface StreamRow {
  key: string;
  messageId: string | null;
  author: {
    id: string;
    email: string;
    name: string | null;
    avatarUpdatedAt: string | Date | null;
  };
  body: string;
  mentions: MessageMentionView[];
  embeds: MessageEmbed[];
  attachments: OutboxFileRef[];
  quote: StreamQuote | null;
  time: string;
  edited: boolean;
  canEdit: boolean;
  canReply: boolean;
  editing: boolean;
  delivery: "success" | "loading" | "failed" | null;
  errorCode: string | null;
  clientId: string | null;
  focused: boolean;
  system: { event: MessageSystemEvent; subject: Message["subject"]; call: Message["call"] } | null;
  lead: boolean;
  gapBefore: boolean;
}

function quoteFromReplyTo(replyTo: MessageReplyTo | null): StreamQuote | null {
  if (!replyTo) {
    return null;
  }
  return {
    id: replyTo.id,
    authorLabel: authorLabel(replyTo.author),
    bodyPreview: replyTo.bodyPreview,
  };
}

function toConfirmedRow(item: Message): Omit<StreamRow, "lead" | "gapBefore"> {
  const own = callerId.value != null && item.author.id === callerId.value;
  return {
    key: item.id,
    messageId: item.id,
    author: item.author,
    body: item.body,
    mentions: item.mentions,
    embeds: item.embeds,
    attachments: item.attachments.map(toOutboxFileRef),
    quote: quoteFromReplyTo(item.replyTo),
    time: formatMessageTime(item.createdAt, locale.value),
    edited: item.editedAt != null,
    canEdit: own && !props.readOnly,
    canReply: !props.readOnly,
    editing: editingId.value === item.id,
    delivery: acknowledged.value.has(item.id) ? ("success" as const) : null,
    errorCode: null,
    clientId: null,
    focused: item.id === focusId.value,
    system: item.systemEvent
      ? { event: item.systemEvent, subject: item.subject, call: item.call }
      : null,
  };
}

function leadsRun(
  row: Pick<StreamRow, "system" | "quote" | "author">,
  previous: Pick<StreamRow, "system" | "author"> | undefined,
): boolean {
  if (row.system) {
    return false;
  }
  return (
    row.quote != null ||
    !previous ||
    previous.system != null ||
    previous.author.id !== row.author.id
  );
}

function decorate(items: Omit<StreamRow, "lead" | "gapBefore">[]): StreamRow[] {
  return items.map((row, index, all) => {
    const lead = leadsRun(row, all[index - 1]);
    return {
      ...row,
      lead,
      gapBefore: index > 0 && lead,
    };
  });
}

const aroundRows = computed(() => decorate(aroundOrdered.value.map(toConfirmedRow)));

const tailRows = computed(() => {
  const live = liveOrdered.value.map(toConfirmedRow);
  const pending = outbox.items
    .filter((item) => item.roomId === roomId.value && item.kind === "chat")
    .map((item) => ({
      key: item.clientId,
      messageId: null as string | null,
      author: item.author,
      body: item.body,
      mentions: [] as MessageMentionView[],
      embeds: [] as MessageEmbed[],
      attachments: item.files,
      quote:
        item.parentId && item.quoteAuthorLabel && item.quoteBodyPreview != null
          ? {
              id: item.parentId,
              authorLabel: item.quoteAuthorLabel,
              bodyPreview: item.quoteBodyPreview,
            }
          : null,
      time: formatMessageTime(item.enqueuedAt, locale.value),
      edited: false,
      canEdit: false,
      canReply: false,
      editing: false,
      delivery: item.status === "failed" ? ("failed" as const) : ("loading" as const),
      errorCode: item.errorCode,
      clientId: item.clientId,
      focused: false,
      system: null,
    }));
  const lastAround = aroundRows.value.at(-1);
  const decorated = decorate([...live, ...pending]);
  if (decorated.length === 0) {
    return decorated;
  }
  const [first, ...rest] = decorated;
  if (!first) {
    return decorated;
  }
  const lead = leadsRun(first, lastAround);
  return [{ ...first, lead, gapBefore: Boolean(lastAround) && lead }, ...rest];
});

const empty = computed(() => aroundRows.value.length === 0 && tailRows.value.length === 0);

watch(roomId, () => {
  body.value = "";
  leaveEdit(false);
  clearQuote();
  pinToBottom.value = !focused.value;
  scrolledFocusId.value = null;
});

watch(focusId, (id) => {
  pinToBottom.value = id == null;
  scrolledFocusId.value = null;
});

watch([aroundReady, focusId], async ([ready, id]) => {
  if (!ready || !id || scrolledFocusId.value === id) {
    return;
  }
  pinToBottom.value = false;
  await nextTick();
  const element = scroller.value?.querySelector(`[data-message-id="${CSS.escape(id)}"]`);
  if (element instanceof HTMLElement) {
    element.scrollIntoView({ block: "center" });
    scrolledFocusId.value = id;
  }
});

watch([aroundRows, tailRows, pinToBottom], async () => {
  if (!pinToBottom.value) {
    return;
  }
  await nextTick();
  const element = scroller.value;
  if (element) {
    element.scrollTop = element.scrollHeight;
  }
});

function authorLabel(author: { name: string | null; email: string }): string {
  const name = author.name?.trim() ?? "";
  if (name.length > 0) {
    return name;
  }
  return author.email;
}

async function loadOlder(): Promise<void> {
  const element = scroller.value;
  const previousHeight = element?.scrollHeight ?? 0;
  pinToBottom.value = false;
  if (useAroundFocus.value) {
    await olderQuery.fetchNextPage();
  } else {
    await messagesQuery.fetchNextPage();
  }
  await nextTick();
  if (element) {
    element.scrollTop = element.scrollHeight - previousHeight;
  }
}

async function loadNewer(): Promise<void> {
  pinToBottom.value = false;
  await newerQuery.fetchNextPage();
}

function embedKindMap(embeds: readonly { id: string; kind: string }[]): Record<string, string> {
  return Object.fromEntries(embeds.map((embed) => [embed.id, embed.kind]));
}

function mentionLabelMap(mentions: MessageMentionView[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const mention of mentions) {
    map[mention.userId] = mention.label;
  }
  return map;
}

function clearQuote(): void {
  quoteTarget.value = null;
}

function leaveEdit(restoreStash: boolean): void {
  editingId.value = null;
  editingPreview.value = null;
  editingHasAttachments.value = false;
  editBody.value = "";
  editMentionLabels.value = {};
  editEmbedKinds.value = {};
  editError.value = null;
  if (restoreStash) {
    body.value = stashBody.value;
  }
  stashBody.value = "";
}

function startEdit(message: Message): void {
  if (props.readOnly || message.author.id !== callerId.value) {
    return;
  }
  clearQuote();
  if (editingId.value == null) {
    stashBody.value = body.value;
  }
  editingId.value = message.id;
  editMentionLabels.value = mentionLabelMap(message.mentions);
  editEmbedKinds.value = embedKindMap(message.embeds);
  editingPreview.value = messagePreview(message.body, editMentionLabels.value);
  editingHasAttachments.value = message.attachments.length > 0;
  editBody.value = message.body;
  editError.value = null;
}

function startQuote(message: Message): void {
  if (props.readOnly) {
    return;
  }
  if (editingId.value != null) {
    leaveEdit(true);
  }
  quoteTarget.value = {
    id: message.id,
    authorLabel: authorLabel(message.author),
    bodyPreview: messagePreview(message.body, mentionLabelMap(message.mentions)),
  };
}

function onCancelComposer(): void {
  if (editingId.value) {
    leaveEdit(true);
    return;
  }
  clearQuote();
}

function onSubmit(value: { body: string; fileIds: string[]; files: OutboxFileRef[] }): void {
  if (editingId.value) {
    editError.value = null;
    saveEdit.mutate({ id: editingId.value, body: value.body });
    return;
  }
  const quote = quoteTarget.value;
  outbox.enqueue({
    kind: "chat",
    roomId: roomId.value,
    body: value.body,
    fileIds: value.fileIds,
    files: value.files,
    ...(quote
      ? {
          parentId: quote.id,
          quoteAuthorLabel: quote.authorLabel,
          quoteBodyPreview: quote.bodyPreview,
        }
      : {}),
  });
  clearQuote();
  pinToBottom.value = true;
}

function onRetry(clientId: string | null): void {
  if (!clientId) {
    return;
  }
  outbox.retry(clientId);
  pinToBottom.value = true;
}

function findConfirmed(messageId: string): Message | null {
  for (const item of aroundOrdered.value) {
    if (item.id === messageId) {
      return item;
    }
  }
  for (const item of liveOrdered.value) {
    if (item.id === messageId) {
      return item;
    }
  }
  return null;
}

function onEditClick(messageId: string | null): void {
  if (!messageId) {
    return;
  }
  const message = findConfirmed(messageId);
  if (message) {
    startEdit(message);
  }
}

function onReplyClick(messageId: string | null): void {
  if (!messageId) {
    return;
  }
  const message = findConfirmed(messageId);
  if (message) {
    startQuote(message);
  }
}

function openQuotePermalink(parentId: string): void {
  void router.push({
    name: "room-message",
    params: { roomId: roomId.value, messageId: parentId },
  });
}
</script>

<template>
  <div class="message-stream">
    <div class="message-stream-body">
      <div ref="scroller" class="message-stream-scroller">
        <div class="message-stream-stack">
          <RoomPendingState v-if="pagePending" variant="stream" />
          <NText v-else-if="pageError" type="error">{{ messageFor(pageError) }}</NText>
          <template v-else>
            <NButton
              v-if="hasOlder"
              quaternary
              type="primary"
              :loading="olderLoading"
              @click="loadOlder"
            >
              {{ t("rooms.loadOlder") }}
            </NButton>
            <NText v-if="empty" depth="3">{{ t("rooms.empty") }}</NText>
            <template v-for="row in aroundRows" :key="row.key">
              <SystemMessageRow
                v-if="row.system"
                :data-message-id="row.messageId ?? undefined"
                :event="row.system.event"
                :actor="row.author"
                :subject="row.system.subject"
                :call="row.system.call"
                :viewer-id="callerId"
                :room-kind="roomKind"
                :body="row.body"
                :time="row.time"
                :focused="row.focused"
              />
              <NFlex
                v-else
                align="start"
                :size="10"
                :wrap="false"
                :data-message-id="row.messageId ?? undefined"
                :class="[
                  'message-row',
                  {
                    'message-row--separated': row.gapBefore,
                    'message-row--focused': row.focused,
                    'message-row--editing': row.editing,
                  },
                ]"
              >
                <PersonHotspot v-if="row.lead" :person="row.author">
                  <PresenceIndicator :user-id="row.author.id">
                    <PersonAvatar :person="row.author" />
                  </PresenceIndicator>
                </PersonHotspot>
                <div v-else class="message-avatar-placeholder" />
                <NFlex class="message-body" vertical :size="2">
                  <NFlex
                    v-if="row.lead"
                    class="message-headline"
                    justify="space-between"
                    align="baseline"
                    :wrap="false"
                  >
                    <PersonHotspot :person="row.author">
                      <NText class="message-author" strong>{{ authorLabel(row.author) }}</NText>
                    </PersonHotspot>
                    <NFlex class="message-meta" align="center" :size="6" :wrap="false">
                      <MessagePermalinkTime
                        v-if="row.messageId"
                        :room-id="roomId"
                        :message-id="row.messageId"
                        :label="row.time"
                      />
                      <NText v-else class="message-time" depth="3">{{ row.time }}</NText>
                      <MessageDeliveryMark
                        v-if="row.delivery"
                        :status="row.delivery"
                        :error-code="row.errorCode"
                        @retry="onRetry(row.clientId)"
                      />
                    </NFlex>
                  </NFlex>
                  <MessageQuoteBar
                    v-if="row.quote"
                    :author-label="row.quote.authorLabel"
                    :preview="row.quote.bodyPreview"
                    @activate="openQuotePermalink(row.quote.id)"
                  />
                  <NFlex
                    class="message-line"
                    justify="space-between"
                    align="baseline"
                    :size="12"
                    :wrap="false"
                  >
                    <NFlex
                      v-if="row.body.trim().length > 0 || row.edited"
                      class="message-content"
                      align="baseline"
                      :size="6"
                      :wrap="false"
                    >
                      <MessageBody
                        v-if="row.body.trim().length > 0"
                        :body="row.body"
                        :mentions="row.mentions"
                        :embeds="row.embeds"
                        :room-id="roomId"
                      />
                      <NText v-if="row.edited" class="message-edited" depth="3">
                        {{ t("rooms.edited") }}
                      </NText>
                    </NFlex>
                    <NFlex class="message-meta" align="center" :size="6" :wrap="false">
                      <MessageDeliveryMark
                        v-if="!row.lead && row.delivery"
                        :status="row.delivery"
                        :error-code="row.errorCode"
                        @retry="onRetry(row.clientId)"
                      />
                      <NButton
                        v-if="row.canReply"
                        class="message-reply"
                        quaternary
                        circle
                        size="tiny"
                        :aria-label="t('rooms.replyToMessage')"
                        @click="onReplyClick(row.messageId)"
                      >
                        <ReplyIcon :size="14" />
                      </NButton>
                      <NButton
                        v-if="row.canEdit"
                        class="message-edit"
                        quaternary
                        circle
                        size="tiny"
                        :aria-label="t('rooms.editMessage')"
                        @click="onEditClick(row.messageId)"
                      >
                        <PencilIcon :size="14" />
                      </NButton>
                    </NFlex>
                  </NFlex>
                  <MessageAttachments :message-id="row.messageId" :files="row.attachments" />
                </NFlex>
              </NFlex>
            </template>
            <NButton
              v-if="hasNewer"
              quaternary
              type="primary"
              :loading="newerQuery.isFetchingNextPage.value"
              @click="loadNewer"
            >
              {{ t("rooms.loadNewer") }}
            </NButton>
            <template v-for="row in tailRows" :key="row.key">
              <SystemMessageRow
                v-if="row.system"
                :data-message-id="row.messageId ?? undefined"
                :event="row.system.event"
                :actor="row.author"
                :subject="row.system.subject"
                :call="row.system.call"
                :viewer-id="callerId"
                :room-kind="roomKind"
                :body="row.body"
                :time="row.time"
              />
              <NFlex
                v-else
                align="start"
                :size="10"
                :wrap="false"
                :data-message-id="row.messageId ?? undefined"
                :class="[
                  'message-row',
                  {
                    'message-row--separated': row.gapBefore,
                    'message-row--editing': row.editing,
                  },
                ]"
              >
                <PersonHotspot v-if="row.lead" :person="row.author">
                  <PresenceIndicator :user-id="row.author.id">
                    <PersonAvatar :person="row.author" />
                  </PresenceIndicator>
                </PersonHotspot>
                <div v-else class="message-avatar-placeholder" />
                <NFlex class="message-body" vertical :size="2">
                  <NFlex
                    v-if="row.lead"
                    class="message-headline"
                    justify="space-between"
                    align="baseline"
                    :wrap="false"
                  >
                    <PersonHotspot :person="row.author">
                      <NText class="message-author" strong>{{ authorLabel(row.author) }}</NText>
                    </PersonHotspot>
                    <NFlex class="message-meta" align="center" :size="6" :wrap="false">
                      <MessagePermalinkTime
                        v-if="row.messageId"
                        :room-id="roomId"
                        :message-id="row.messageId"
                        :label="row.time"
                      />
                      <NText v-else class="message-time" depth="3">{{ row.time }}</NText>
                      <MessageDeliveryMark
                        v-if="row.delivery"
                        :status="row.delivery"
                        :error-code="row.errorCode"
                        @retry="onRetry(row.clientId)"
                      />
                    </NFlex>
                  </NFlex>
                  <MessageQuoteBar
                    v-if="row.quote"
                    :author-label="row.quote.authorLabel"
                    :preview="row.quote.bodyPreview"
                    @activate="openQuotePermalink(row.quote.id)"
                  />
                  <NFlex
                    class="message-line"
                    justify="space-between"
                    align="baseline"
                    :size="12"
                    :wrap="false"
                  >
                    <NFlex
                      v-if="row.body.trim().length > 0 || row.edited"
                      class="message-content"
                      align="baseline"
                      :size="6"
                      :wrap="false"
                    >
                      <MessageBody
                        v-if="row.body.trim().length > 0"
                        :body="row.body"
                        :mentions="row.mentions"
                        :embeds="row.embeds"
                        :room-id="roomId"
                      />
                      <NText v-if="row.edited" class="message-edited" depth="3">
                        {{ t("rooms.edited") }}
                      </NText>
                    </NFlex>
                    <NFlex class="message-meta" align="center" :size="6" :wrap="false">
                      <MessageDeliveryMark
                        v-if="!row.lead && row.delivery"
                        :status="row.delivery"
                        :error-code="row.errorCode"
                        @retry="onRetry(row.clientId)"
                      />
                      <NButton
                        v-if="row.canReply"
                        class="message-reply"
                        quaternary
                        circle
                        size="tiny"
                        :aria-label="t('rooms.replyToMessage')"
                        @click="onReplyClick(row.messageId)"
                      >
                        <ReplyIcon :size="14" />
                      </NButton>
                      <NButton
                        v-if="row.canEdit"
                        class="message-edit"
                        quaternary
                        circle
                        size="tiny"
                        :aria-label="t('rooms.editMessage')"
                        @click="onEditClick(row.messageId)"
                      >
                        <PencilIcon :size="14" />
                      </NButton>
                    </NFlex>
                  </NFlex>
                  <MessageAttachments :message-id="row.messageId" :files="row.attachments" />
                </NFlex>
              </NFlex>
            </template>
          </template>
        </div>
      </div>
      <div v-if="!readOnly" class="message-composer">
        <MessageComposer
          v-model:body="composerBody"
          :room-id="roomId"
          :disabled="!aroundReady || saveEdit.isPending.value"
          :busy="saveEdit.isPending.value"
          :error="editError"
          :editing-preview="editingPreview"
          :editing-has-attachments="editingHasAttachments"
          :quote-author-label="quoteAuthorLabel"
          :quote-preview="quotePreview"
          :mentions-enabled="mentionsEnabled"
          :commands-enabled="commandsEnabled"
          :mention-labels="editMentionLabels"
          :embed-kinds="editEmbedKinds"
          :room-kind="roomKind"
          :submit-label="editingId ? t('rooms.saveEdit') : t('rooms.send')"
          @submit="onSubmit"
          @cancel="onCancelComposer"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.message-stream,
.message-stream-body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
}

.message-stream-body {
  gap: 12px;
}

.message-stream-scroller {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
}

.message-stream-stack {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: auto;
}

.message-body {
  flex: 1;
  min-width: 0;
  min-height: 0;
}

.message-row,
.message-headline,
.message-line {
  min-width: 0;
  max-width: 100%;
}

.message-row:hover {
  background-color: color-mix(in srgb, var(--primary-color) 4%, transparent);
  border-radius: 8px;
}

.message-author {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.message-row--separated {
  margin-top: 12px;
}

.message-row--focused {
  border-radius: 8px;
  animation: permalink-focus-flash 5s ease-out;
}

.message-row--editing {
  margin-inline: -6px;
  padding: 6px 6px 6px 8px;
  border-radius: 10px;
  background-color: color-mix(in srgb, var(--primary-color) 8%, transparent);
}

.message-avatar-placeholder {
  width: 32px;
  flex-shrink: 0;
}

.message-content {
  min-width: 0;
  flex: 1;
}

.message-edited {
  flex-shrink: 0;
  font-size: 11px;
  font-style: italic;
  letter-spacing: 0.01em;
  opacity: 0.78;
}

.message-edit,
.message-reply {
  flex-shrink: 0;
  color: var(--text-color-3);
  opacity: 0;
  transition:
    opacity 0.12s ease,
    background-color 0.12s ease,
    color 0.12s ease;
}

.message-row:hover .message-edit,
.message-row:hover .message-reply,
.message-row--editing .message-edit {
  opacity: 1;
}

.message-edit:hover,
.message-reply:hover {
  color: var(--primary-color);
}

.message-time,
.message-meta,
.message-composer {
  flex-shrink: 0;
}

@keyframes permalink-focus-flash {
  from {
    background-color: color-mix(in srgb, var(--primary-color) 42%, transparent);
  }
}
</style>
