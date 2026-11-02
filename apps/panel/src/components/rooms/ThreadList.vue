<script setup lang="ts">
import {
  type CreateAnnouncementRootInput as CreateThreadInput,
  type Message,
  type MessageListPage,
} from "@app/contracts";
import { XIcon } from "@lucide/vue";
import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/vue-query";
import { NButton, NCard, NFlex, NText, useMessage } from "naive-ui";
import { computed, nextTick, ref, toRef, watch } from "vue";
import { useI18n } from "vue-i18n";

import { messagesApi } from "@/api/messages.api";
import { queryKeys } from "@/api/query-keys";
import ThreadCard from "@/components/rooms/ThreadCard.vue";
import ThreadComposer from "@/components/rooms/ThreadComposer.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useActiveRoomMarkRead } from "@/composables/useRealtimeRooms";

const props = withDefaults(
  defineProps<{ roomId: string; readOnly?: boolean; focusMessageId?: string | null }>(),
  {
    readOnly: false,
    focusMessageId: null,
  },
);

const roomId = toRef(props, "roomId");
const { t } = useI18n();
const message = useMessage();
const queryClient = useQueryClient();
const { messageFor } = useErrorMessage();

const composerOpen = ref(false);
const title = ref("");
const body = ref("");
const writeError = ref<string | null>(null);
const scrolledFocusId = ref<string | null>(null);

const focusId = computed(() => props.focusMessageId);

const focusedQuery = useQuery({
  queryKey: computed(() => queryKeys.messages.detail(focusId.value ?? "")),
  queryFn: () => messagesApi.get(focusId.value ?? ""),
  enabled: computed(() => focusId.value != null && focusId.value.length > 0),
});

const focusRootId = computed(() => {
  const focused = focusedQuery.data.value;
  if (!focused) {
    return focusId.value;
  }
  return focused.parentId ?? focused.id;
});

const focusReplyId = computed(() => {
  const focused = focusedQuery.data.value;
  if (!focused?.parentId) {
    return null;
  }
  return focused.id;
});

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

const postRoot = useMutation({
  mutationFn: (input: CreateThreadInput) => messagesApi.createThread(roomId.value, input),
  onSuccess: (created) => {
    writeError.value = null;
    title.value = "";
    body.value = "";
    composerOpen.value = false;
    prependRoot(created);
    message.success(t("rooms.threadPosted"));
  },
  onError: (error: unknown) => {
    writeError.value = messageFor(error);
  },
});

watch(roomId, () => {
  writeError.value = null;
  title.value = "";
  body.value = "";
  composerOpen.value = false;
  threadSequences.value = new Map();
  scrolledFocusId.value = null;
});

watch(
  () => focusedQuery.data.value,
  (focused) => {
    if (!focused) {
      return;
    }
    const rootId = focused.parentId ?? focused.id;
    if (roots.value.some((root) => root.id === rootId)) {
      return;
    }
    if (!focused.parentId) {
      prependRoot(focused);
      return;
    }
    void messagesApi.get(focused.parentId).then((root) => {
      queryClient.setQueryData(queryKeys.messages.detail(root.id), root);
      prependRoot(root);
    });
  },
);

watch([focusRootId, roots], async ([rootId]) => {
  if (!rootId || scrolledFocusId.value === rootId) {
    return;
  }
  if (!roots.value.some((root) => root.id === rootId)) {
    return;
  }
  await nextTick();
  const element = globalThis.document.querySelector(`[data-thread-id="${CSS.escape(rootId)}"]`);
  if (element instanceof HTMLElement) {
    element.scrollIntoView({ block: "center" });
    scrolledFocusId.value = rootId;
  }
});

function prependRoot(created: Message): void {
  queryClient.setQueryData<InfiniteData<MessageListPage>>(
    queryKeys.rooms.messages(roomId.value),
    (current) => {
      if (current?.pages.some((page) => page.data.some((row) => row.id === created.id))) {
        return current;
      }
      if (!current || current.pages.length === 0) {
        return {
          pages: [{ data: [created], nextCursor: null, hasMore: false }],
          pageParams: [undefined],
        };
      }
      const [first, ...rest] = current.pages;
      if (!first) {
        return {
          pages: [{ data: [created], nextCursor: null, hasMore: false }],
          pageParams: [undefined],
        };
      }
      return {
        ...current,
        pages: [{ ...first, data: [created, ...first.data] }, ...rest],
      };
    },
  );
}

function loadMore(): void {
  void rootsQuery.fetchNextPage();
}

function closeComposer(): void {
  composerOpen.value = false;
}

function onSubmit(value: { title: string; body?: string }): void {
  writeError.value = null;
  postRoot.mutate(value);
}
</script>

<template>
  <NFlex vertical :size="16">
    <template v-if="!readOnly">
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
          :busy="postRoot.isPending.value"
          :error="writeError"
          @submit="onSubmit"
        />
      </NCard>
    </template>

    <NText v-if="rootsQuery.isPending.value" depth="3">{{ t("common.loading") }}</NText>
    <NText v-else-if="rootsQuery.isError.value" type="error">
      {{ messageFor(rootsQuery.error.value) }}
    </NText>
    <template v-else>
      <NText v-if="roots.length === 0" depth="3">{{ t("rooms.rootsEmpty") }}</NText>
      <ThreadCard
        v-for="root in roots"
        :key="root.id"
        :room-id="roomId"
        :thread="root"
        :read-only="readOnly"
        :focus-root="focusRootId === root.id && focusReplyId == null"
        :focus-reply-id="focusRootId === root.id ? focusReplyId : null"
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
