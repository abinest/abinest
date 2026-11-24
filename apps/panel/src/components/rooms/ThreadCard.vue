<script setup lang="ts">
import { type Message, type MessageMentionView, messagePreview } from "@abinest/contracts";
import { ChevronRightIcon, PencilIcon } from "@lucide/vue";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/vue-query";
import { NButton, NCard, NDivider, NFlex, NText } from "naive-ui";
import { computed, nextTick, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { RouterLink } from "vue-router";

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
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import ThreadComposer from "@/components/rooms/ThreadComposer.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { applyMessageUpdated } from "@/composables/useRealtimeRooms";
import { type OutboxFileRef, toOutboxFileRef } from "@/lib/outbox-files";
import { useAuthStore } from "@/stores/auth.store";
import { useOutboxStore } from "@/stores/outbox.store";

const props = withDefaults(
  defineProps<{
    roomId: string;
    thread: Message;
    readOnly?: boolean;
    isolated?: boolean;
    focusRoot?: boolean;
    focusReplyId?: string | null;
  }>(),
  { readOnly: false, isolated: false, focusRoot: false, focusReplyId: null },
);

const emit = defineEmits<{
  renderedSequence: [sequence: number];
}>();

const { t, locale } = useI18n();
const queryClient = useQueryClient();
const auth = useAuthStore();
const outbox = useOutboxStore();
const { messageFor } = useErrorMessage();

const showAll = ref(props.isolated);
const threadPermalink = computed(() => ({
  name: "room-message" as const,
  params: { roomId: props.roomId, messageId: props.thread.id },
}));
const replyOpen = ref(false);
const body = ref("");

type EditTarget = { kind: "root"; id: string } | { kind: "reply"; id: string };

const editTarget = ref<EditTarget | null>(null);
const editTitle = ref("");
const editBody = ref("");
const editPreview = ref<string | null>(null);
const editMentionLabels = ref<Record<string, string>>({});
const editEmbedKinds = ref<Record<string, string>>({});
const editError = ref<string | null>(null);
const stashReplyBody = ref("");
const stashReplyOpen = ref(false);

const callerId = computed(() => auth.user?.id ?? null);
const editingRoot = computed(
  () => editTarget.value?.kind === "root" && editTarget.value.id === props.thread.id,
);
const editingReplyId = computed(() =>
  editTarget.value?.kind === "reply" ? editTarget.value.id : null,
);
const replyComposerBody = computed({
  get: () => (editTarget.value?.kind === "reply" ? editBody.value : body.value),
  set: (value: string) => {
    if (editTarget.value?.kind === "reply") {
      editBody.value = value;
      return;
    }
    body.value = value;
  },
});

const repliesQuery = useInfiniteQuery({
  queryKey: computed(() => queryKeys.messages.replies(props.thread.id)),
  queryFn: ({ pageParam }) =>
    messagesApi.listReplies(props.thread.id, {
      limit: 20,
      cursor: pageParam,
      sort: "createdAt:desc",
    }),
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
});

const replies = computed(() => {
  const pages = repliesQuery.data.value?.pages ?? [];
  const items = [...pages].reverse().flatMap((page) => [...page.data].reverse());
  const byId = new Map<string, Message>();
  for (const item of items) {
    byId.set(item.id, item);
  }
  return [...byId.values()];
});
const visibleReplies = computed(() => (showAll.value ? replies.value : replies.value.slice(-3)));
const pendingReplies = computed(() =>
  outbox.items.filter(
    (item) =>
      item.roomId === props.roomId && item.kind === "reply" && item.threadId === props.thread.id,
  ),
);
const editingReplyHasAttachments = computed(() => {
  const id = editingReplyId.value;
  if (!id) {
    return false;
  }
  return (replies.value.find((reply) => reply.id === id)?.attachments.length ?? 0) > 0;
});
const hasMoreReplies = computed(
  () => replies.value.length > 3 || repliesQuery.hasNextPage.value === true,
);

const highestRenderedSequence = computed(() => {
  let max = props.thread.sequence;
  for (const reply of visibleReplies.value) {
    max = Math.max(max, reply.sequence);
  }
  return max;
});

watch(
  highestRenderedSequence,
  (sequence) => {
    emit("renderedSequence", sequence);
  },
  { immediate: true },
);

watch(
  () => props.focusReplyId,
  (replyId) => {
    if (!replyId) {
      return;
    }
    void revealFocusedReply(replyId);
  },
  { immediate: true },
);

watch(
  () => props.roomId,
  () => {
    leaveEdit(false);
  },
);

watch(
  () => [props.isolated, repliesQuery.isSuccess.value] as const,
  ([isolated, success]) => {
    if (!isolated || !success) {
      return;
    }
    void revealAll();
  },
  { immediate: true },
);

async function revealFocusedReply(replyId: string): Promise<void> {
  showAll.value = true;
  while (
    repliesQuery.hasNextPage.value === true &&
    !replies.value.some((reply) => reply.id === replyId)
  ) {
    await repliesQuery.fetchNextPage();
  }
  await nextTick();
  const element = globalThis.document.querySelector(`[data-message-id="${CSS.escape(replyId)}"]`);
  if (element instanceof HTMLElement) {
    element.scrollIntoView({ block: "center" });
  }
}

const postedAt = computed(() => formatMessageTime(props.thread.createdAt, locale.value));

const saveEdit = useMutation({
  mutationFn: (input: { id: string; title?: string; body?: string }) =>
    messagesApi.update(input.id, {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.body !== undefined ? { body: input.body } : {}),
    }),
  onSuccess: (message) => {
    editError.value = null;
    applyMessageUpdated(queryClient, message);
    leaveEdit(true);
  },
  onError: (error: unknown) => {
    editError.value = messageFor(error);
  },
});

function authorLabel(author: { name: string | null; email: string }): string {
  const name = author.name?.trim() ?? "";
  if (name.length > 0) {
    return name;
  }
  return author.email;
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

function canEdit(message: Message): boolean {
  return !props.readOnly && callerId.value != null && message.author.id === callerId.value;
}

function leaveEdit(restoreStash: boolean): void {
  editTarget.value = null;
  editTitle.value = "";
  editBody.value = "";
  editPreview.value = null;
  editMentionLabels.value = {};
  editEmbedKinds.value = {};
  editError.value = null;
  if (restoreStash) {
    body.value = stashReplyBody.value;
    replyOpen.value = stashReplyOpen.value;
  } else {
    replyOpen.value = false;
  }
  stashReplyBody.value = "";
  stashReplyOpen.value = false;
}

function startRootEdit(): void {
  if (!canEdit(props.thread)) {
    return;
  }
  if (editTarget.value == null) {
    stashReplyBody.value = body.value;
    stashReplyOpen.value = replyOpen.value;
  }
  editTarget.value = { kind: "root", id: props.thread.id };
  editTitle.value = props.thread.title ?? "";
  editMentionLabels.value = mentionLabelMap(props.thread.mentions);
  editEmbedKinds.value = embedKindMap(props.thread.embeds);
  editBody.value = props.thread.body;
  editPreview.value = messagePreview(
    props.thread.title ?? props.thread.body,
    editMentionLabels.value,
  );
  editError.value = null;
}

function startReplyEdit(reply: Message): void {
  if (!canEdit(reply)) {
    return;
  }
  if (editTarget.value == null) {
    stashReplyBody.value = body.value;
    stashReplyOpen.value = replyOpen.value;
  }
  editTarget.value = { kind: "reply", id: reply.id };
  editTitle.value = "";
  editMentionLabels.value = mentionLabelMap(reply.mentions);
  editEmbedKinds.value = embedKindMap(reply.embeds);
  editBody.value = reply.body;
  editPreview.value = messagePreview(reply.body, editMentionLabels.value);
  editError.value = null;
  replyOpen.value = true;
}

function attachmentViews(files: Message["attachments"]): OutboxFileRef[] {
  return files.map(toOutboxFileRef);
}

async function revealAll(): Promise<void> {
  showAll.value = true;
  while (repliesQuery.hasNextPage.value) {
    await repliesQuery.fetchNextPage();
  }
}

function onShowAll(): void {
  void revealAll();
}

function replyStamp(value: string): string {
  return formatMessageTime(value, locale.value);
}

function onSubmit(value: { body: string; fileIds: string[]; files: OutboxFileRef[] }): void {
  if (editTarget.value?.kind === "reply") {
    editError.value = null;
    saveEdit.mutate({ id: editTarget.value.id, body: value.body });
    return;
  }
  outbox.enqueue({
    kind: "reply",
    roomId: props.roomId,
    threadId: props.thread.id,
    body: value.body,
    fileIds: value.fileIds,
    files: value.files,
  });
  replyOpen.value = true;
}

function onRootEditSubmit(value: {
  title: string;
  body?: string;
  fileIds: string[];
  files: OutboxFileRef[];
}): void {
  if (editTarget.value?.kind !== "root") {
    return;
  }
  editError.value = null;
  saveEdit.mutate({
    id: editTarget.value.id,
    title: value.title,
    body: value.body ?? "",
  });
}
</script>

<template>
  <div
    :data-thread-id="thread.id"
    :data-message-id="thread.id"
    :class="{
      'thread-card--focused': focusRoot,
      'thread-card--editing': editingRoot,
    }"
  >
    <NCard size="small">
      <NFlex vertical :size="8">
        <NFlex align="center" :size="10" :wrap="false">
          <PersonHotspot :person="thread.author">
            <PresenceIndicator :user-id="thread.author.id">
              <PersonAvatar :person="thread.author" />
            </PresenceIndicator>
          </PersonHotspot>
          <NFlex class="thread-author" justify="space-between" align="baseline" :wrap="false">
            <PersonHotspot :person="thread.author">
              <NText strong>{{ authorLabel(thread.author) }}</NText>
            </PersonHotspot>
            <NFlex align="center" :size="6" :wrap="false">
              <MessagePermalinkTime
                class="thread-time"
                :room-id="roomId"
                :message-id="thread.id"
                :label="postedAt"
              />
              <NButton
                v-if="canEdit(thread)"
                class="message-edit"
                quaternary
                circle
                size="tiny"
                :aria-label="t('rooms.editMessage')"
                @click="startRootEdit"
              >
                <PencilIcon :size="14" />
              </NButton>
            </NFlex>
          </NFlex>
        </NFlex>
        <ThreadComposer
          v-if="editingRoot"
          v-model:title="editTitle"
          v-model:body="editBody"
          :room-id="roomId"
          :busy="saveEdit.isPending.value"
          :error="editError"
          :editing-preview="editPreview"
          :mention-labels="editMentionLabels"
          :embed-kinds="editEmbedKinds"
          @submit="onRootEditSubmit"
          @cancel="leaveEdit(true)"
        />
        <div v-else class="thread-root-body">
          <NFlex align="baseline" :size="6" :wrap="false">
            <RouterLink v-if="!isolated" class="thread-title-link" :to="threadPermalink">
              <NText strong>{{ thread.title }}</NText>
            </RouterLink>
            <NText v-else strong>{{ thread.title }}</NText>
            <RouterLink v-if="!isolated" v-slot="{ href, navigate }" :to="threadPermalink" custom>
              <NButton
                tag="a"
                class="thread-open"
                :href="href"
                quaternary
                circle
                size="tiny"
                :aria-label="t('rooms.openThread')"
                @click="navigate"
              >
                <ChevronRightIcon :size="14" />
              </NButton>
            </RouterLink>
            <NText v-if="thread.editedAt && !thread.body" class="message-edited" depth="3">
              {{ t("rooms.edited") }}
            </NText>
          </NFlex>
          <NFlex v-if="thread.body" align="baseline" :size="6" :wrap="false">
            <MessageBody
              :body="thread.body"
              :mentions="thread.mentions"
              :embeds="thread.embeds"
              :room-id="roomId"
            />
            <NText v-if="thread.editedAt" class="message-edited" depth="3">
              {{ t("rooms.edited") }}
            </NText>
          </NFlex>
          <MessageAttachments
            :message-id="thread.id"
            :files="attachmentViews(thread.attachments)"
          />
        </div>

        <NDivider
          v-if="
            visibleReplies.length > 0 ||
            pendingReplies.length > 0 ||
            repliesQuery.isPending.value ||
            repliesQuery.isError.value
          "
          class="thread-divider"
        />

        <NText v-if="repliesQuery.isPending.value" depth="3">{{ t("common.loading") }}</NText>
        <NText v-else-if="repliesQuery.isError.value" type="error">
          {{ messageFor(repliesQuery.error.value) }}
        </NText>
        <div v-else class="thread-replies">
          <NButton
            v-if="!isolated && !showAll && hasMoreReplies"
            text
            :loading="repliesQuery.isFetchingNextPage.value"
            @click="onShowAll"
          >
            {{ t("rooms.showAllReplies") }}
          </NButton>
          <NFlex v-if="visibleReplies.length > 0 || pendingReplies.length > 0" vertical :size="8">
            <NFlex
              v-for="reply in visibleReplies"
              :key="reply.id"
              align="start"
              :size="10"
              :wrap="false"
              :data-message-id="reply.id"
              :class="[
                'thread-reply-row',
                {
                  'thread-reply-row--focused': focusReplyId === reply.id,
                  'thread-reply-row--editing': editingReplyId === reply.id,
                },
              ]"
            >
              <PersonHotspot :person="reply.author">
                <PresenceIndicator :user-id="reply.author.id">
                  <PersonAvatar :person="reply.author" :size="24" />
                </PresenceIndicator>
              </PersonHotspot>
              <NFlex class="thread-reply" vertical :size="2">
                <NFlex justify="space-between" align="baseline" :wrap="false">
                  <PersonHotspot :person="reply.author">
                    <NText strong>{{ authorLabel(reply.author) }}</NText>
                  </PersonHotspot>
                  <NFlex align="center" :size="6" :wrap="false">
                    <MessagePermalinkTime
                      class="thread-time"
                      :room-id="roomId"
                      :message-id="reply.id"
                      :label="replyStamp(reply.createdAt)"
                    />
                    <NButton
                      v-if="canEdit(reply)"
                      class="message-edit"
                      quaternary
                      circle
                      size="tiny"
                      :aria-label="t('rooms.editMessage')"
                      @click="startReplyEdit(reply)"
                    >
                      <PencilIcon :size="14" />
                    </NButton>
                  </NFlex>
                </NFlex>
                <NFlex v-if="reply.body || reply.editedAt" align="baseline" :size="6" :wrap="false">
                  <MessageBody
                    v-if="reply.body"
                    :body="reply.body"
                    :mentions="reply.mentions"
                    :embeds="reply.embeds"
                    :room-id="roomId"
                  />
                  <NText v-if="reply.editedAt" class="message-edited" depth="3">
                    {{ t("rooms.edited") }}
                  </NText>
                </NFlex>
                <MessageAttachments
                  :message-id="reply.id"
                  :files="attachmentViews(reply.attachments)"
                />
              </NFlex>
            </NFlex>
            <NFlex
              v-for="item in pendingReplies"
              :key="item.clientId"
              align="start"
              :size="10"
              :wrap="false"
              class="thread-reply-row"
            >
              <PersonHotspot :person="item.author">
                <PresenceIndicator :user-id="item.author.id">
                  <PersonAvatar :person="item.author" :size="24" />
                </PresenceIndicator>
              </PersonHotspot>
              <NFlex class="thread-reply" vertical :size="2">
                <NFlex justify="space-between" align="baseline" :wrap="false">
                  <PersonHotspot :person="item.author">
                    <NText strong>{{ authorLabel(item.author) }}</NText>
                  </PersonHotspot>
                  <NFlex align="center" :size="6" :wrap="false">
                    <NText class="thread-time" depth="3">{{ replyStamp(item.enqueuedAt) }}</NText>
                    <MessageDeliveryMark
                      :status="item.status === 'failed' ? 'failed' : 'loading'"
                      :error-code="item.errorCode"
                      @retry="outbox.retry(item.clientId)"
                    />
                  </NFlex>
                </NFlex>
                <MessageBody v-if="item.body.trim().length > 0" :body="item.body" :mentions="[]" />
                <MessageAttachments :message-id="null" :files="item.files" />
              </NFlex>
            </NFlex>
          </NFlex>
        </div>
        <div v-if="!readOnly && !editingRoot" class="thread-reply-footer">
          <NDivider class="thread-divider">
            <NButton text @click="replyOpen = true">{{ t("rooms.replyToThread") }}</NButton>
          </NDivider>
          <MessageComposer
            v-if="replyOpen || editingReplyId"
            v-model:body="replyComposerBody"
            :room-id="roomId"
            :busy="editingReplyId ? saveEdit.isPending.value : false"
            :error="editingReplyId ? editError : null"
            :editing-preview="editingReplyId ? editPreview : null"
            :editing-has-attachments="editingReplyHasAttachments"
            :mention-labels="editMentionLabels"
            :embed-kinds="editEmbedKinds"
            :submit-label="editingReplyId ? t('rooms.saveEdit') : t('rooms.reply')"
            @submit="onSubmit"
            @cancel="leaveEdit(true)"
          />
        </div>
      </NFlex>
    </NCard>
  </div>
</template>

<style scoped>
.thread-author,
.thread-reply {
  flex: 1;
  min-width: 0;
}

.thread-root-body,
.thread-replies,
.thread-reply-footer {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.thread-title-link {
  min-width: 0;
  color: inherit;
  text-decoration: none;
}

.thread-title-link:hover {
  text-decoration: underline;
}

.thread-open {
  flex-shrink: 0;
}

.thread-time {
  flex-shrink: 0;
}

.thread-divider {
  margin: 4px 0;
}

.message-edited {
  flex-shrink: 0;
  font-size: 11px;
  font-style: italic;
  letter-spacing: 0.01em;
  opacity: 0.78;
}

.message-edit {
  flex-shrink: 0;
  opacity: 0;
  color: var(--n-text-color-3, currentColor);
  transition:
    opacity 0.12s ease,
    background-color 0.12s ease,
    color 0.12s ease;
}

.thread-card--editing .message-edit,
.thread-reply-row:hover .message-edit,
.thread-reply-row--editing .message-edit,
:deep(.n-card):hover .message-edit {
  opacity: 1;
}

.message-edit:hover {
  color: var(--primary-color);
}

.thread-card--focused :deep(.n-card) {
  animation: permalink-focus-flash 2s ease-out;
}

.thread-reply-row--focused,
.thread-reply-row--editing {
  border-radius: 10px;
}

.thread-reply-row--focused {
  animation: permalink-focus-flash 2s ease-out;
}

.thread-reply-row--editing {
  margin-inline: -4px;
  padding: 6px 4px 6px 8px;
  background-color: color-mix(in srgb, var(--primary-color) 8%, transparent);
}

@keyframes permalink-focus-flash {
  from {
    background-color: color-mix(in srgb, var(--primary-color) 22%, transparent);
  }
}
</style>
