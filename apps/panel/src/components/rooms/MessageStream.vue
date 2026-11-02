<script setup lang="ts">
import { type Message, type MessageMentionView } from "@app/contracts";
import { useInfiniteQuery, useQuery } from "@tanstack/vue-query";
import { NButton, NFlex, NText } from "naive-ui";
import { computed, nextTick, ref, toRef, watch } from "vue";
import { useI18n } from "vue-i18n";

import { messagesApi } from "@/api/messages.api";
import { queryKeys } from "@/api/query-keys";
import { formatMessageTime } from "@/components/rooms/format-message-time";
import MessageBody from "@/components/rooms/MessageBody.vue";
import MessageComposer from "@/components/rooms/MessageComposer.vue";
import MessageDeliveryMark from "@/components/rooms/MessageDeliveryMark.vue";
import MessagePermalinkTime from "@/components/rooms/MessagePermalinkTime.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useActiveRoomMarkRead } from "@/composables/useRealtimeRooms";
import { useOutboxStore } from "@/stores/outbox.store";

const props = withDefaults(
  defineProps<{ roomId: string; readOnly?: boolean; focusMessageId?: string | null }>(),
  {
    readOnly: false,
    focusMessageId: null,
  },
);

const AROUND_PAGE = 10;

const roomId = toRef(props, "roomId");
const { t, locale } = useI18n();
const outbox = useOutboxStore();
const { messageFor } = useErrorMessage();

const body = ref("");
const scroller = ref<HTMLElement | null>(null);
const pinToBottom = ref(true);
const scrolledFocusId = ref<string | null>(null);

const focusId = computed(() => props.focusMessageId);
const focused = computed(() => focusId.value != null && focusId.value.length > 0);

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

const targetQuery = useQuery({
  queryKey: computed(() => queryKeys.messages.detail(focusId.value ?? "")),
  queryFn: () => messagesApi.get(focusId.value ?? ""),
  enabled: focused,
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
  enabled: focused,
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
  enabled: focused,
});

const streamOrdered = computed(() => {
  const pages = messagesQuery.data.value?.pages ?? [];
  return [...pages].reverse().flatMap((page) => [...page.data].reverse());
});

const olderOrdered = computed(() => {
  const pages = olderQuery.data.value?.pages ?? [];
  return [...pages].reverse().flatMap((page) => [...page.data].reverse());
});

const newerOrdered = computed(() => {
  const pages = newerQuery.data.value?.pages ?? [];
  return pages.flatMap((page) => page.data);
});

const pinnedMessage = computed(() => (focused.value ? (targetQuery.data.value ?? null) : null));

const aroundOrdered = computed(() => {
  if (!focused.value) {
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
  if (!focused.value) {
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
  if (!focused.value) {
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
  if (!focused.value) {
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
  if (!focused.value) {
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
  focused.value ? olderQuery.hasNextPage.value === true : messagesQuery.hasNextPage.value === true,
);

const olderLoading = computed(() =>
  focused.value ? olderQuery.isFetchingNextPage.value : messagesQuery.isFetchingNextPage.value,
);

const hasNewer = computed(() => {
  if (!focused.value || newerQuery.hasNextPage.value !== true) {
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

interface StreamRow {
  key: string;
  messageId: string | null;
  author: { id: string; email: string; name: string | null };
  body: string;
  mentions: MessageMentionView[];
  time: string;
  delivery: "success" | "loading" | "failed" | null;
  errorCode: string | null;
  clientId: string | null;
  focused: boolean;
  lead: boolean;
  gapBefore: boolean;
}

function toConfirmedRow(item: Message): Omit<StreamRow, "lead" | "gapBefore"> {
  return {
    key: item.id,
    messageId: item.id,
    author: item.author,
    body: item.body,
    mentions: item.mentions,
    time: formatMessageTime(item.createdAt, locale.value),
    delivery: acknowledged.value.has(item.id) ? ("success" as const) : null,
    errorCode: null,
    clientId: null,
    focused: item.id === focusId.value,
  };
}

function decorate(items: Omit<StreamRow, "lead" | "gapBefore">[]): StreamRow[] {
  return items.map((row, index, all) => {
    const previous = all[index - 1];
    const lead = previous?.author.id !== row.author.id;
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
      time: formatMessageTime(item.enqueuedAt, locale.value),
      delivery: item.status === "failed" ? ("failed" as const) : ("loading" as const),
      errorCode: item.errorCode,
      clientId: item.clientId,
      focused: false,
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
  const lead = lastAround?.author.id !== first.author.id;
  return [{ ...first, lead, gapBefore: Boolean(lastAround) && lead }, ...rest];
});

const empty = computed(() => aroundRows.value.length === 0 && tailRows.value.length === 0);

watch(roomId, () => {
  body.value = "";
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
  if (focused.value) {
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
    <div class="message-stream-body">
      <div ref="scroller" class="message-stream-scroller">
        <div class="message-stream-stack">
          <NText v-if="pagePending" depth="3">{{ t("common.loading") }}</NText>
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
            <NFlex
              v-for="row in aroundRows"
              :key="row.key"
              align="start"
              :size="10"
              :wrap="false"
              :data-message-id="row.messageId ?? undefined"
              :class="[
                'message-row',
                {
                  'message-row--separated': row.gapBefore,
                  'message-row--focused': row.focused,
                },
              ]"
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
                <NFlex
                  class="message-line"
                  justify="space-between"
                  align="baseline"
                  :size="12"
                  :wrap="false"
                >
                  <MessageBody :body="row.body" :mentions="row.mentions" />
                  <NFlex
                    v-if="!row.lead && row.delivery"
                    class="message-meta"
                    align="center"
                    :size="6"
                    :wrap="false"
                  >
                    <MessageDeliveryMark
                      :status="row.delivery"
                      :error-code="row.errorCode"
                      @retry="onRetry(row.clientId)"
                    />
                  </NFlex>
                </NFlex>
              </NFlex>
            </NFlex>
            <NButton
              v-if="hasNewer"
              quaternary
              type="primary"
              :loading="newerQuery.isFetchingNextPage.value"
              @click="loadNewer"
            >
              {{ t("rooms.loadNewer") }}
            </NButton>
            <NFlex
              v-for="row in tailRows"
              :key="row.key"
              align="start"
              :size="10"
              :wrap="false"
              :data-message-id="row.messageId ?? undefined"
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
                <NFlex
                  class="message-line"
                  justify="space-between"
                  align="baseline"
                  :size="12"
                  :wrap="false"
                >
                  <MessageBody :body="row.body" :mentions="row.mentions" />
                  <NFlex
                    v-if="!row.lead && row.delivery"
                    class="message-meta"
                    align="center"
                    :size="6"
                    :wrap="false"
                  >
                    <MessageDeliveryMark
                      :status="row.delivery"
                      :error-code="row.errorCode"
                      @retry="onRetry(row.clientId)"
                    />
                  </NFlex>
                </NFlex>
              </NFlex>
            </NFlex>
          </template>
        </div>
      </div>
      <div v-if="!readOnly" class="message-composer">
        <MessageComposer
          v-model:body="body"
          :room-id="roomId"
          :disabled="!aroundReady"
          :submit-label="t('rooms.send')"
          @submit="onSubmit"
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

.message-avatar-placeholder {
  width: 32px;
  flex-shrink: 0;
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
