<script setup lang="ts">
import {
  type CreateAnnouncementReplyInput as CreateThreadReplyInput,
  type Message,
  type MessageListPage,
} from "@app/contracts";
import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/vue-query";
import { NButton, NCard, NDivider, NFlex, NText } from "naive-ui";
import { computed, nextTick, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import { messagesApi } from "@/api/messages.api";
import { queryKeys } from "@/api/query-keys";
import { formatMessageTime } from "@/components/rooms/format-message-time";
import MessageBody from "@/components/rooms/MessageBody.vue";
import MessageComposer from "@/components/rooms/MessageComposer.vue";
import MessagePermalinkTime from "@/components/rooms/MessagePermalinkTime.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";

const props = withDefaults(
  defineProps<{
    roomId: string;
    thread: Message;
    readOnly?: boolean;
    focusRoot?: boolean;
    focusReplyId?: string | null;
  }>(),
  { readOnly: false, focusRoot: false, focusReplyId: null },
);

const emit = defineEmits<{
  renderedSequence: [sequence: number];
}>();

const { t, locale } = useI18n();
const queryClient = useQueryClient();
const { messageFor } = useErrorMessage();

const showAll = ref(false);
const replyOpen = ref(false);
const body = ref("");
const writeError = ref<string | null>(null);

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

const sendReply = useMutation({
  mutationFn: (input: CreateThreadReplyInput) => messagesApi.createReply(props.roomId, input),
  onSuccess: (created) => {
    writeError.value = null;
    body.value = "";
    appendReply(created);
    replyOpen.value = true;
  },
  onError: (error: unknown) => {
    writeError.value = messageFor(error);
  },
});

function authorLabel(author: { name: string | null; email: string }): string {
  const name = author.name?.trim() ?? "";
  if (name.length > 0) {
    return name;
  }
  return author.email;
}

function appendReply(created: Message): void {
  queryClient.setQueryData<InfiniteData<MessageListPage>>(
    queryKeys.messages.replies(props.thread.id),
    (current) => {
      if (!current || current.pages.length === 0) {
        return current;
      }
      if (current.pages.some((page) => page.data.some((row) => row.id === created.id))) {
        return current;
      }
      const [first, ...rest] = current.pages;
      if (!first) {
        return current;
      }
      return {
        ...current,
        pages: [{ ...first, data: [created, ...first.data] }, ...rest],
      };
    },
  );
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

function onSubmit(value: string): void {
  writeError.value = null;
  sendReply.mutate({ parentId: props.thread.id, body: value });
}
</script>

<template>
  <div
    :data-thread-id="thread.id"
    :data-message-id="thread.id"
    :class="{ 'thread-card--focused': focusRoot }"
  >
    <NCard size="small">
      <NFlex vertical :size="8">
        <NFlex align="center" :size="10" :wrap="false">
          <PersonAvatar :person="thread.author" />
          <NFlex class="thread-author" justify="space-between" align="baseline" :wrap="false">
            <NText strong>{{ authorLabel(thread.author) }}</NText>
            <MessagePermalinkTime
              class="thread-time"
              :room-id="roomId"
              :message-id="thread.id"
              :label="postedAt"
            />
          </NFlex>
        </NFlex>
        <NText strong>{{ thread.title }}</NText>
        <MessageBody v-if="thread.body" :body="thread.body" :mentions="thread.mentions" />

        <NDivider
          v-if="
            visibleReplies.length > 0 || repliesQuery.isPending.value || repliesQuery.isError.value
          "
          class="thread-divider"
        />

        <NText v-if="repliesQuery.isPending.value" depth="3">{{ t("common.loading") }}</NText>
        <NText v-else-if="repliesQuery.isError.value" type="error">
          {{ messageFor(repliesQuery.error.value) }}
        </NText>
        <template v-else>
          <NButton
            v-if="!showAll && hasMoreReplies"
            text
            :loading="repliesQuery.isFetchingNextPage.value"
            @click="onShowAll"
          >
            {{ t("rooms.showAllReplies") }}
          </NButton>
          <NFlex v-if="visibleReplies.length > 0" vertical :size="8">
            <NFlex
              v-for="reply in visibleReplies"
              :key="reply.id"
              align="start"
              :size="10"
              :wrap="false"
              :data-message-id="reply.id"
              :class="{ 'thread-reply-row--focused': focusReplyId === reply.id }"
            >
              <PersonAvatar :person="reply.author" :size="24" />
              <NFlex class="thread-reply" vertical :size="2">
                <NFlex justify="space-between" align="baseline" :wrap="false">
                  <NText strong>{{ authorLabel(reply.author) }}</NText>
                  <MessagePermalinkTime
                    class="thread-time"
                    :room-id="roomId"
                    :message-id="reply.id"
                    :label="replyStamp(reply.createdAt)"
                  />
                </NFlex>
                <MessageBody :body="reply.body" :mentions="reply.mentions" />
              </NFlex>
            </NFlex>
          </NFlex>
        </template>
        <template v-if="!readOnly">
          <NDivider class="thread-divider">
            <NButton text @click="replyOpen = true">{{ t("rooms.replyToThread") }}</NButton>
          </NDivider>
          <MessageComposer
            v-if="replyOpen"
            v-model:body="body"
            :room-id="roomId"
            :busy="sendReply.isPending.value"
            :error="writeError"
            :submit-label="t('rooms.reply')"
            @submit="onSubmit"
          />
        </template>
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

.thread-time {
  flex-shrink: 0;
}

.thread-divider {
  margin: 4px 0;
}

.thread-card--focused :deep(.n-card) {
  animation: permalink-focus-flash 5s ease-out;
}

.thread-reply-row--focused {
  border-radius: 8px;
  animation: permalink-focus-flash 5s ease-out;
}

@keyframes permalink-focus-flash {
  from {
    background-color: color-mix(in srgb, var(--primary-color) 42%, transparent);
  }
}
</style>
