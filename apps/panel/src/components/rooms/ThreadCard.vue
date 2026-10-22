<script setup lang="ts">
import { type Message } from "@app/contracts";
import { useInfiniteQuery } from "@tanstack/vue-query";
import { NButton, NCard, NDivider, NFlex, NText } from "naive-ui";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import { messagesApi } from "@/api/messages.api";
import { queryKeys } from "@/api/query-keys";
import { formatMessageTime } from "@/components/rooms/format-message-time";
import MessageBody from "@/components/rooms/MessageBody.vue";
import MessageComposer from "@/components/rooms/MessageComposer.vue";
import MessageDeliveryMark from "@/components/rooms/MessageDeliveryMark.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useOutboxStore } from "@/stores/outbox.store";

const props = defineProps<{
  roomId: string;
  thread: Message;
}>();

const emit = defineEmits<{
  renderedSequence: [sequence: number];
}>();

const { t, locale } = useI18n();
const outbox = useOutboxStore();
const { messageFor } = useErrorMessage();

const showAll = ref(false);
const replyOpen = ref(false);
const body = ref("");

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
const pendingReplies = computed(() =>
  outbox.items.filter((item) => item.kind === "reply" && item.threadId === props.thread.id),
);
const acknowledged = computed(() => new Set(outbox.acknowledgedIds));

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

const postedAt = computed(() => formatMessageTime(props.thread.createdAt, locale.value));

function authorLabel(author: { name: string | null; email: string }): string {
  const name = author.name?.trim() ?? "";
  if (name.length > 0) {
    return name;
  }
  return author.email;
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
  outbox.enqueue({
    kind: "reply",
    roomId: props.roomId,
    threadId: props.thread.id,
    body: value,
  });
}

function onRetry(clientId: string): void {
  outbox.retry(clientId);
}
</script>

<template>
  <NCard size="small">
    <NFlex vertical :size="8">
      <NFlex align="center" :size="10" :wrap="false">
        <PersonAvatar :person="thread.author" />
        <NFlex class="thread-author" justify="space-between" align="baseline" :wrap="false">
          <NText strong>{{ authorLabel(thread.author) }}</NText>
          <NFlex class="thread-meta" align="center" :size="6" :wrap="false">
            <NText class="thread-time" depth="3">{{ postedAt }}</NText>
            <MessageDeliveryMark v-if="acknowledged.has(thread.id)" status="success" />
          </NFlex>
        </NFlex>
      </NFlex>
      <NText strong>{{ thread.title }}</NText>
      <MessageBody v-if="thread.body" :body="thread.body" :mentions="thread.mentions" />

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
          >
            <PersonAvatar :person="reply.author" :size="24" />
            <NFlex class="thread-reply" vertical :size="2">
              <NFlex justify="space-between" align="baseline" :wrap="false">
                <NText strong>{{ authorLabel(reply.author) }}</NText>
                <NFlex class="thread-meta" align="center" :size="6" :wrap="false">
                  <NText class="thread-time" depth="3">{{ replyStamp(reply.createdAt) }}</NText>
                  <MessageDeliveryMark v-if="acknowledged.has(reply.id)" status="success" />
                </NFlex>
              </NFlex>
              <MessageBody :body="reply.body" :mentions="reply.mentions" />
            </NFlex>
          </NFlex>
        </NFlex>
      </template>
      <NFlex v-if="pendingReplies.length > 0" vertical :size="8">
        <NFlex
          v-for="reply in pendingReplies"
          :key="reply.clientId"
          align="start"
          :size="10"
          :wrap="false"
        >
          <PersonAvatar :person="reply.author" :size="24" />
          <NFlex class="thread-reply" vertical :size="2">
            <NFlex justify="space-between" align="baseline" :wrap="false">
              <NText strong>{{ authorLabel(reply.author) }}</NText>
              <NFlex class="thread-meta" align="center" :size="6" :wrap="false">
                <NText class="thread-time" depth="3">{{ replyStamp(reply.enqueuedAt) }}</NText>
                <MessageDeliveryMark
                  :status="reply.status === 'failed' ? 'failed' : 'loading'"
                  :error-code="reply.errorCode"
                  @retry="onRetry(reply.clientId)"
                />
              </NFlex>
            </NFlex>
            <MessageBody :body="reply.body" />
          </NFlex>
        </NFlex>
      </NFlex>
      <NDivider class="thread-divider">
        <NButton text @click="replyOpen = true">{{ t("rooms.replyToThread") }}</NButton>
      </NDivider>
      <MessageComposer
        v-if="replyOpen"
        v-model:body="body"
        :room-id="roomId"
        :submit-label="t('rooms.reply')"
        @submit="onSubmit"
      />
    </NFlex>
  </NCard>
</template>

<style scoped>
.thread-author,
.thread-reply {
  flex: 1;
  min-width: 0;
}

.thread-time,
.thread-meta {
  flex-shrink: 0;
}

.thread-divider {
  margin: 4px 0;
}
</style>
