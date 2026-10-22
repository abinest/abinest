<script setup lang="ts">
import { type CreateChatMessageInput, type Message, type MessageListPage } from "@app/contracts";
import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/vue-query";
import { NButton, NFlex, NText, useMessage } from "naive-ui";
import { computed, nextTick, ref, toRef, watch } from "vue";
import { useI18n } from "vue-i18n";

import { messagesApi } from "@/api/messages.api";
import { queryKeys } from "@/api/query-keys";
import { formatMessageTime } from "@/components/rooms/format-message-time";
import MessageBody from "@/components/rooms/MessageBody.vue";
import MessageComposer from "@/components/rooms/MessageComposer.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useActiveRoomMarkRead } from "@/composables/useRealtimeRooms";

const props = defineProps<{ roomId: string }>();

const roomId = toRef(props, "roomId");
const { t, locale } = useI18n();
const message = useMessage();
const queryClient = useQueryClient();
const { messageFor } = useErrorMessage();

const body = ref("");
const writeError = ref<string | null>(null);
const scroller = ref<HTMLElement | null>(null);
const pinToBottom = ref(true);

const messagesQuery = useInfiniteQuery({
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

const ordered = computed(() => {
  const pages = messagesQuery.data.value?.pages ?? [];
  return [...pages].reverse().flatMap((page) => [...page.data].reverse());
});

const highestSequence = computed(() =>
  ordered.value.reduce((max, item) => Math.max(max, item.sequence), 0),
);

useActiveRoomMarkRead(
  () => roomId.value,
  () => highestSequence.value,
);

const rows = computed(() =>
  ordered.value.map((item, index) => {
    const previous = ordered.value[index - 1];
    const lead = previous?.author.id !== item.author.id;
    return {
      id: item.id,
      lead,
      gapBefore: index > 0 && lead,
      author: item.author,
      body: item.body,
      mentions: item.mentions,
      time: formatMessageTime(item.createdAt, locale.value),
    };
  }),
);

const sendMessage = useMutation({
  mutationFn: (input: CreateChatMessageInput) => messagesApi.createChat(roomId.value, input),
  onSuccess: (created) => {
    writeError.value = null;
    body.value = "";
    prependNewest(created);
    pinToBottom.value = true;
  },
  onError: (error: unknown) => {
    writeError.value = messageFor(error);
  },
});

watch(roomId, () => {
  writeError.value = null;
  body.value = "";
  pinToBottom.value = true;
});

watch(ordered, async () => {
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

function prependNewest(created: Message): void {
  queryClient.setQueryData<InfiniteData<MessageListPage>>(
    queryKeys.rooms.messages(roomId.value),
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

async function loadOlder(): Promise<void> {
  const element = scroller.value;
  const previousHeight = element?.scrollHeight ?? 0;
  pinToBottom.value = false;
  await messagesQuery.fetchNextPage();
  await nextTick();
  if (element) {
    element.scrollTop = element.scrollHeight - previousHeight;
  }
}

function onSubmit(value: string): void {
  writeError.value = null;
  sendMessage.mutate({ body: value });
}
</script>

<template>
  <div class="message-stream">
    <NFlex class="message-stream-content" vertical :size="12">
      <div ref="scroller" class="message-stream-scroller">
        <NText v-if="messagesQuery.isPending.value" depth="3">{{ t("common.loading") }}</NText>
        <NText v-else-if="messagesQuery.isError.value" type="error">
          {{ messageFor(messagesQuery.error.value) }}
        </NText>
        <template v-else>
          <NButton
            v-if="messagesQuery.hasNextPage.value"
            quaternary
            :loading="messagesQuery.isFetchingNextPage.value"
            @click="loadOlder"
          >
            {{ t("rooms.loadOlder") }}
          </NButton>
          <NText v-if="ordered.length === 0" depth="3">{{ t("rooms.empty") }}</NText>
          <NFlex v-else vertical :size="4">
            <NFlex
              v-for="row in rows"
              :key="row.id"
              align="start"
              :size="10"
              :wrap="false"
              :class="{ 'message-row--separated': row.gapBefore }"
            >
              <PersonAvatar v-if="row.lead" :person="row.author" />
              <div v-else class="message-avatar-placeholder" />
              <NFlex class="message-body" vertical :size="2">
                <NFlex v-if="row.lead" justify="space-between" align="baseline" :wrap="false">
                  <NText strong>{{ authorLabel(row.author) }}</NText>
                  <NText class="message-time" depth="3">{{ row.time }}</NText>
                </NFlex>
                <NFlex justify="space-between" align="baseline" :size="12" :wrap="false">
                  <MessageBody :body="row.body" :mentions="row.mentions" />
                  <NText v-if="!row.lead" class="message-time" depth="3">{{ row.time }}</NText>
                </NFlex>
              </NFlex>
            </NFlex>
          </NFlex>
        </template>
      </div>
      <div class="message-composer">
        <MessageComposer
          v-model:body="body"
          :room-id="roomId"
          :busy="sendMessage.isPending.value"
          :disabled="!messagesQuery.isSuccess.value"
          :error="writeError"
          :submit-label="t('rooms.send')"
          @submit="onSubmit"
        />
      </div>
    </NFlex>
  </div>
</template>

<style scoped>
.message-stream {
  display: flex;
  height: calc(100dvh - 120px - 1.875rem);
}

.message-stream-content,
.message-body {
  flex: 1;
  min-width: 0;
  min-height: 0;
}

.message-stream-scroller {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.message-row--separated {
  margin-top: 12px;
}

.message-avatar-placeholder {
  width: 32px;
  flex-shrink: 0;
}

.message-time,
.message-composer {
  flex-shrink: 0;
}

.message-composer {
  padding-top: 12px;
}
</style>
