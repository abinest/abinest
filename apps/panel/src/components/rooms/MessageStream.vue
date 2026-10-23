<script setup lang="ts">
import { type MessageMentionView } from "@app/contracts";
import { useInfiniteQuery } from "@tanstack/vue-query";
import { NButton, NFlex, NText } from "naive-ui";
import { computed, nextTick, ref, toRef, watch } from "vue";
import { useI18n } from "vue-i18n";

import { messagesApi } from "@/api/messages.api";
import { queryKeys } from "@/api/query-keys";
import { formatMessageTime } from "@/components/rooms/format-message-time";
import MessageBody from "@/components/rooms/MessageBody.vue";
import MessageComposer from "@/components/rooms/MessageComposer.vue";
import MessageDeliveryMark from "@/components/rooms/MessageDeliveryMark.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useActiveRoomMarkRead } from "@/composables/useRealtimeRooms";
import { useOutboxStore } from "@/stores/outbox.store";

const props = withDefaults(defineProps<{ roomId: string; readOnly?: boolean }>(), {
  readOnly: false,
});

const roomId = toRef(props, "roomId");
const { t, locale } = useI18n();
const outbox = useOutboxStore();
const { messageFor } = useErrorMessage();

const body = ref("");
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

const acknowledged = computed(() => new Set(outbox.acknowledgedIds));

const rows = computed(() => {
  const confirmed = ordered.value.map((item) => ({
    key: item.id,
    author: item.author,
    body: item.body,
    mentions: item.mentions,
    time: formatMessageTime(item.createdAt, locale.value),
    delivery: acknowledged.value.has(item.id) ? ("success" as const) : null,
    errorCode: null as string | null,
    clientId: null as string | null,
  }));
  const pending = outbox.items
    .filter((item) => item.roomId === roomId.value && item.kind === "chat")
    .map((item) => ({
      key: item.clientId,
      author: item.author,
      body: item.body,
      mentions: [] as MessageMentionView[],
      time: formatMessageTime(item.enqueuedAt, locale.value),
      delivery: item.status === "failed" ? ("failed" as const) : ("loading" as const),
      errorCode: item.errorCode,
      clientId: item.clientId,
    }));

  return [...confirmed, ...pending].map((row, index, all) => {
    const previous = all[index - 1];
    const lead = previous?.author.id !== row.author.id;
    return {
      ...row,
      lead,
      gapBefore: index > 0 && lead,
    };
  });
});

watch(roomId, () => {
  body.value = "";
  pinToBottom.value = true;
});

watch(rows, async () => {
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
  await messagesQuery.fetchNextPage();
  await nextTick();
  if (element) {
    element.scrollTop = element.scrollHeight - previousHeight;
  }
}

function onSubmit(value: string): void {
  outbox.enqueue({ kind: "chat", roomId: roomId.value, body: value });
  pinToBottom.value = true;
}

function onRetry(clientId: string | null): void {
  if (!clientId) {
    return;
  }
  outbox.retry(clientId);
  pinToBottom.value = true;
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
          <NText v-if="rows.length === 0" depth="3">{{ t("rooms.empty") }}</NText>
          <NFlex v-else vertical :size="4">
            <NFlex
              v-for="row in rows"
              :key="row.key"
              align="start"
              :size="10"
              :wrap="false"
              :class="['message-row', { 'message-row--separated': row.gapBefore }]"
            >
              <PersonAvatar v-if="row.lead" :person="row.author" />
              <div v-else class="message-avatar-placeholder" />
              <NFlex class="message-body" vertical :size="2">
                <NFlex
                  v-if="row.lead"
                  class="message-headline"
                  justify="space-between"
                  align="baseline"
                  :wrap="false"
                >
                  <NText class="message-author" strong>{{ authorLabel(row.author) }}</NText>
                  <NFlex class="message-meta" align="center" :size="6" :wrap="false">
                    <NText class="message-time" depth="3">{{ row.time }}</NText>
                    <MessageDeliveryMark
                      v-if="row.delivery"
                      :status="row.delivery"
                      :error-code="row.errorCode"
                      @retry="onRetry(row.clientId)"
                    />
                  </NFlex>
                </NFlex>
                <NFlex
                  class="message-line"
                  justify="space-between"
                  align="baseline"
                  :size="12"
                  :wrap="false"
                >
                  <MessageBody :body="row.body" :mentions="row.mentions" />
                  <NFlex
                    v-if="!row.lead"
                    class="message-meta"
                    align="center"
                    :size="6"
                    :wrap="false"
                  >
                    <NText class="message-time" depth="3">{{ row.time }}</NText>
                    <MessageDeliveryMark
                      v-if="row.delivery"
                      :status="row.delivery"
                      :error-code="row.errorCode"
                      @retry="onRetry(row.clientId)"
                    />
                  </NFlex>
                </NFlex>
              </NFlex>
            </NFlex>
          </NFlex>
        </template>
      </div>
      <div v-if="!readOnly" class="message-composer">
        <MessageComposer
          v-model:body="body"
          :room-id="roomId"
          :disabled="!messagesQuery.isSuccess.value"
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
  overflow-x: hidden;
  overflow-y: auto;
}

.message-row,
.message-headline,
.message-line {
  min-width: 0;
  max-width: 100%;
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

.message-avatar-placeholder {
  width: 32px;
  flex-shrink: 0;
}

.message-time,
.message-meta,
.message-composer {
  flex-shrink: 0;
}

.message-composer {
  padding-top: 12px;
}
</style>
