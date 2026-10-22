<script setup lang="ts">
import { type Message } from "@app/contracts";
import { XIcon } from "@lucide/vue";
import { useInfiniteQuery } from "@tanstack/vue-query";
import { NButton, NCard, NFlex, NText } from "naive-ui";
import { computed, ref, toRef, watch } from "vue";
import { useI18n } from "vue-i18n";

import { messagesApi } from "@/api/messages.api";
import { queryKeys } from "@/api/query-keys";
import { formatMessageTime } from "@/components/rooms/format-message-time";
import MessageBody from "@/components/rooms/MessageBody.vue";
import MessageDeliveryMark from "@/components/rooms/MessageDeliveryMark.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import ThreadCard from "@/components/rooms/ThreadCard.vue";
import ThreadComposer from "@/components/rooms/ThreadComposer.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useActiveRoomMarkRead } from "@/composables/useRealtimeRooms";
import { useOutboxStore } from "@/stores/outbox.store";

const props = defineProps<{ roomId: string }>();

const roomId = toRef(props, "roomId");
const { t, locale } = useI18n();
const outbox = useOutboxStore();
const { messageFor } = useErrorMessage();

const composerOpen = ref(false);
const title = ref("");
const body = ref("");

const rootsQuery = useInfiniteQuery({
  queryKey: computed(() => queryKeys.rooms.messages(roomId.value)),
  queryFn: ({ pageParam }) =>
    messagesApi.list(roomId.value, {
      limit: 20,
      cursor: pageParam,
      sort: "lastActivityAt:desc",
    }),
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
});

const roots = computed(() => {
  const items = rootsQuery.data.value?.pages.flatMap((page) => page.data) ?? [];
  const byId = new Map<string, Message>();
  for (const item of items) {
    byId.set(item.id, item);
  }
  return [...byId.values()].sort((a, b) => {
    const byActivity = b.lastActivityAt.localeCompare(a.lastActivityAt);
    return byActivity !== 0 ? byActivity : b.id.localeCompare(a.id);
  });
});

const pendingThreads = computed(() =>
  outbox.items
    .filter((item) => item.roomId === roomId.value && item.kind === "thread")
    .slice()
    .reverse(),
);

/** Highest sequence rendered across roots and their visible replies. */
const threadSequences = ref(new Map<string, number>());

const highestSequence = computed(() => {
  let max = 0;
  for (const root of roots.value) {
    max = Math.max(max, root.sequence, threadSequences.value.get(root.id) ?? 0);
  }
  return max;
});

useActiveRoomMarkRead(
  () => roomId.value,
  () => highestSequence.value,
);

function onThreadRenderedSequence(threadId: string, sequence: number): void {
  const current = threadSequences.value.get(threadId) ?? 0;
  if (sequence <= current) {
    return;
  }
  const next = new Map(threadSequences.value);
  next.set(threadId, sequence);
  threadSequences.value = next;
}

watch(roomId, () => {
  title.value = "";
  body.value = "";
  composerOpen.value = false;
  threadSequences.value = new Map();
});

function loadMore(): void {
  void rootsQuery.fetchNextPage();
}

function closeComposer(): void {
  composerOpen.value = false;
}

function onSubmit(value: { title: string; body?: string }): void {
  outbox.enqueue({
    kind: "thread",
    roomId: roomId.value,
    title: value.title,
    body: value.body ?? "",
  });
  composerOpen.value = false;
}

function authorLabel(author: { name: string | null; email: string }): string {
  const name = author.name?.trim() ?? "";
  if (name.length > 0) {
    return name;
  }
  return author.email;
}

function onRetry(clientId: string): void {
  outbox.retry(clientId);
}
</script>

<template>
  <NFlex vertical :size="16">
    <NButton v-if="!composerOpen" block @click="composerOpen = true">
      {{ t("rooms.postInChannel") }}
    </NButton>
    <NCard v-else size="small">
      <template #header>{{ t("rooms.postInChannel") }}</template>
      <template #header-extra>
        <NButton quaternary circle :aria-label="t('common.close')" @click="closeComposer">
          <XIcon :size="16" />
        </NButton>
      </template>
      <ThreadComposer
        v-model:title="title"
        v-model:body="body"
        :room-id="roomId"
        @submit="onSubmit"
      />
    </NCard>

    <NCard v-for="item in pendingThreads" :key="item.clientId" size="small">
      <NFlex vertical :size="8">
        <NFlex align="center" :size="10" :wrap="false">
          <PersonAvatar :person="item.author" />
          <NFlex class="thread-author" justify="space-between" align="baseline" :wrap="false">
            <NText strong>{{ authorLabel(item.author) }}</NText>
            <NFlex class="thread-meta" align="center" :size="6" :wrap="false">
              <NText depth="3">{{ formatMessageTime(item.enqueuedAt, locale) }}</NText>
              <MessageDeliveryMark
                :status="item.status === 'failed' ? 'failed' : 'loading'"
                :error-code="item.errorCode"
                @retry="onRetry(item.clientId)"
              />
            </NFlex>
          </NFlex>
        </NFlex>
        <NText strong>{{ item.title }}</NText>
        <MessageBody v-if="item.body" :body="item.body" />
      </NFlex>
    </NCard>

    <NText v-if="rootsQuery.isPending.value" depth="3">{{ t("common.loading") }}</NText>
    <NText v-else-if="rootsQuery.isError.value" type="error">
      {{ messageFor(rootsQuery.error.value) }}
    </NText>
    <template v-else>
      <NText v-if="roots.length === 0 && pendingThreads.length === 0" depth="3">
        {{ t("rooms.rootsEmpty") }}
      </NText>
      <ThreadCard
        v-for="root in roots"
        :key="root.id"
        :room-id="roomId"
        :thread="root"
        @rendered-sequence="(sequence) => onThreadRenderedSequence(root.id, sequence)"
      />
      <NButton
        v-if="rootsQuery.hasNextPage.value"
        quaternary
        :loading="rootsQuery.isFetchingNextPage.value"
        @click="loadMore"
      >
        {{ t("rooms.loadMore") }}
      </NButton>
    </template>
  </NFlex>
</template>

<style scoped>
.thread-author {
  flex: 1;
  min-width: 0;
}

.thread-meta {
  flex-shrink: 0;
}
</style>
