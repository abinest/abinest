<script setup lang="ts">
import { type Message } from "@abinest/contracts";
import { useInfiniteQuery } from "@tanstack/vue-query";
import { NButton, NFlex, NText } from "naive-ui";
import { computed, ref, toRef, watch } from "vue";
import { useI18n } from "vue-i18n";

import { messagesApi } from "@/api/messages.api";
import { queryKeys } from "@/api/query-keys";
import PendingThreadRoot from "@/components/rooms/PendingThreadRoot.vue";
import RoomPendingState from "@/components/rooms/RoomPendingState.vue";
import ThreadCard from "@/components/rooms/ThreadCard.vue";
import ThreadComposer from "@/components/rooms/ThreadComposer.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useActiveRoomMarkRead } from "@/composables/useRealtimeRooms";
import { type OutboxFileRef } from "@/lib/outbox-files";
import { useOutboxStore } from "@/stores/outbox.store";

const props = withDefaults(defineProps<{ roomId: string; readOnly?: boolean }>(), {
  readOnly: false,
});

const roomId = toRef(props, "roomId");
const { t } = useI18n();
const outbox = useOutboxStore();
const { messageFor } = useErrorMessage();

const composerOpen = ref(false);
const title = ref("");
const body = ref("");

const rootsQuery = useInfiniteQuery({
  queryKey: computed(() => queryKeys.rooms.messages(roomId.value)),
  queryFn: ({ pageParam }) =>
    messagesApi.list(roomId.value, {
      limit: 5,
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

const pendingRoots = computed(() =>
  outbox.items
    .filter((item) => item.roomId === roomId.value && item.kind === "thread")
    .slice()
    .reverse(),
);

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

function onSubmit(value: {
  title: string;
  body?: string;
  fileIds: string[];
  files: OutboxFileRef[];
}): void {
  outbox.enqueue({
    kind: "thread",
    roomId: roomId.value,
    title: value.title,
    body: value.body ?? "",
    fileIds: value.fileIds,
    files: value.files,
  });
  title.value = "";
  body.value = "";
  composerOpen.value = false;
}
</script>

<template>
  <NFlex vertical :size="16">
    <template v-if="!readOnly">
      <NButton v-if="!composerOpen" class="thread-list-post" block @click="composerOpen = true">
        {{ t("rooms.postInChannel") }}
      </NButton>
      <ThreadComposer
        v-else
        v-model:title="title"
        v-model:body="body"
        dismissible
        :room-id="roomId"
        @submit="onSubmit"
        @dismiss="closeComposer"
      />
    </template>

    <RoomPendingState v-if="rootsQuery.isPending.value" variant="threads" />
    <NText v-else-if="rootsQuery.isError.value" type="error">
      {{ messageFor(rootsQuery.error.value) }}
    </NText>
    <template v-else>
      <NText v-if="roots.length === 0 && pendingRoots.length === 0" depth="3">
        {{ t("rooms.rootsEmpty") }}
      </NText>
      <PendingThreadRoot
        v-for="item in pendingRoots"
        :key="item.clientId"
        :item="item"
        @retry="outbox.retry(item.clientId)"
      />
      <ThreadCard
        v-for="root in roots"
        :key="root.id"
        :room-id="roomId"
        :thread="root"
        :read-only="readOnly"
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
