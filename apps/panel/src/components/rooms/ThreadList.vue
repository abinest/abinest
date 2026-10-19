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
  useQueryClient,
} from "@tanstack/vue-query";
import { NButton, NCard, NFlex, NText, useMessage } from "naive-ui";
import { computed, ref, toRef, watch } from "vue";
import { useI18n } from "vue-i18n";

import { messagesApi } from "@/api/messages.api";
import { queryKeys } from "@/api/query-keys";
import ThreadCard from "@/components/rooms/ThreadCard.vue";
import ThreadComposer from "@/components/rooms/ThreadComposer.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";

const props = defineProps<{ roomId: string }>();

const roomId = toRef(props, "roomId");
const { t } = useI18n();
const message = useMessage();
const queryClient = useQueryClient();
const { messageFor } = useErrorMessage();

const composerOpen = ref(false);
const title = ref("");
const body = ref("");
const writeError = ref<string | null>(null);

const rootsQuery = useInfiniteQuery({
  queryKey: computed(() => queryKeys.rooms.messages(roomId.value)),
  queryFn: ({ pageParam }) =>
    messagesApi.list(roomId.value, {
      limit: 20,
      cursor: pageParam,
      sort: "createdAt:desc",
    }),
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
});

const roots = computed(() => rootsQuery.data.value?.pages.flatMap((page) => page.data) ?? []);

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
});

function prependRoot(created: Message): void {
  queryClient.setQueryData<InfiniteData<MessageListPage>>(
    queryKeys.rooms.messages(roomId.value),
    (current) => {
      if (!current || current.pages.length === 0) {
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
        :busy="postRoot.isPending.value"
        :error="writeError"
        @submit="onSubmit"
      />
    </NCard>

    <NText v-if="rootsQuery.isPending.value" depth="3">{{ t("common.loading") }}</NText>
    <NText v-else-if="rootsQuery.isError.value" type="error">
      {{ messageFor(rootsQuery.error.value) }}
    </NText>
    <template v-else>
      <NText v-if="roots.length === 0" depth="3">{{ t("rooms.rootsEmpty") }}</NText>
      <ThreadCard v-for="root in roots" :key="root.id" :room-id="roomId" :thread="root" />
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
