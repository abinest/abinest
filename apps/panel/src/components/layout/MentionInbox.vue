<script setup lang="ts">
import { MESSAGE_MENTIONED_NOTIFICATION_TYPE, type Notification } from "@abinest/contracts";
import { AtSignIcon, EyeIcon } from "@lucide/vue";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/vue-query";
import { AxiosError } from "axios";
import { NButton, NFlex, NIcon, NPopover, NText } from "naive-ui";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import { notificationsApi } from "@/api/notifications.api";
import { queryKeys } from "@/api/query-keys";
import DirectoryAction from "@/components/layout/directory/DirectoryAction.vue";
import { useDirectoryQuery } from "@/composables/useDirectoryQuery";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useNotificationNavError } from "@/composables/useNotificationNavError";
import { mentionRoomLabel } from "@/lib/mention-room-label";

const emit = defineEmits<{ navigate: [] }>();

const PAGE_SIZE = 10;

const { t, locale } = useI18n();
const router = useRouter();
const queryClient = useQueryClient();
const { messageFor } = useErrorMessage();
const { navError } = useNotificationNavError();
// A mention may come from a group that was archived afterwards.
const directoryQuery = useDirectoryQuery(true);

const open = ref(false);
const markingId = ref<string | null>(null);
const markError = ref<string | null>(null);

/** A missing list route still answers 404. The global filter sends `NOT_FOUND`. */
function isUnavailableList(error: unknown): boolean {
  return error instanceof AxiosError && error.response?.status === 404;
}

async function listPage(unread: boolean | undefined, cursor: string | undefined) {
  try {
    return await notificationsApi.list({
      limit: PAGE_SIZE,
      cursor,
      unread,
      type: MESSAGE_MENTIONED_NOTIFICATION_TYPE,
    });
  } catch (error) {
    if (isUnavailableList(error)) {
      return { data: [], nextCursor: null, hasMore: false };
    }
    throw error;
  }
}

const listQuery = useInfiniteQuery({
  queryKey: queryKeys.notifications.mentions.list,
  queryFn: ({ pageParam }) => listPage(undefined, pageParam),
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  refetchInterval: 60_000,
});

const unreadQuery = useInfiniteQuery({
  queryKey: queryKeys.notifications.mentions.unread,
  queryFn: ({ pageParam }) => listPage(true, pageParam),
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  refetchInterval: 60_000,
});

const items = computed(() => listQuery.data.value?.pages.flatMap((page) => page.data) ?? []);

const hasMore = computed(() => listQuery.hasNextPage.value);

const loadingMore = computed(() => listQuery.isFetchingNextPage.value);

const listFailed = computed(() => listQuery.isError.value);

const listError = computed(() => (listFailed.value ? messageFor(listQuery.error.value) : ""));

const showPending = computed(
  () => listQuery.isPending.value && items.value.length === 0 && !listFailed.value,
);

const badge = computed(() => {
  const first = unreadQuery.data.value?.pages[0];
  if (!first || first.data.length === 0) {
    return null;
  }
  return first.hasMore ? "10+" : String(first.data.length);
});

watch(open, (isOpen, wasOpen) => {
  if (!isOpen) {
    markError.value = null;
    return;
  }
  if (wasOpen) {
    return;
  }
  void listQuery.refetch();
  void unreadQuery.refetch();
});

const markRead = useMutation({
  mutationFn: (id: string) => notificationsApi.markRead(id),
  onMutate: (id) => {
    markingId.value = id;
    markError.value = null;
  },
  onSuccess: () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
  },
  onError: (error) => {
    markError.value = messageFor(error);
  },
  onSettled: () => {
    markingId.value = null;
  },
});

function onMarkRead(id: string): void {
  markRead.mutate(id);
}

function loadMore(): void {
  void listQuery.fetchNextPage();
}

function mentionPermalink(row: Notification): { roomId: string; messageId: string } | null {
  if (row.type !== MESSAGE_MENTIONED_NOTIFICATION_TYPE) {
    return null;
  }
  const roomId = row.data?.roomId;
  const messageId = row.data?.messageId;
  if (typeof roomId !== "string" || roomId.length === 0) {
    return null;
  }
  if (typeof messageId !== "string" || messageId.length === 0) {
    return null;
  }
  return { roomId, messageId };
}

function roomLine(row: Notification): string | null {
  if (directoryQuery.isPending.value) {
    return null;
  }
  if (directoryQuery.isError.value || directoryQuery.data.value == null) {
    return t("mentions.roomMissing");
  }
  const roomId = row.data?.roomId;
  if (typeof roomId !== "string" || roomId.length === 0) {
    return t("mentions.roomMissing");
  }
  return mentionRoomLabel(directoryQuery.data.value, roomId) ?? t("mentions.roomMissing");
}

async function onRowActivate(row: Notification): Promise<void> {
  const permalink = mentionPermalink(row);
  if (!permalink) {
    return;
  }
  open.value = false;
  emit("navigate");
  navError.value = null;
  if (row.readAt == null) {
    try {
      await notificationsApi.markRead(row.id);
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    } catch (error) {
      navError.value = messageFor(error);
    }
  }
  void router.push({
    name: "room-message",
    params: { roomId: permalink.roomId, messageId: permalink.messageId },
  });
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(locale.value, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
</script>

<template>
  <NPopover v-model:show="open" trigger="click" placement="bottom-end">
    <template #trigger>
      <span class="mention-trigger">
        <DirectoryAction :icon="AtSignIcon" :label="t('mentions.open')" />
        <span v-if="badge !== null" class="mention-count" aria-hidden="true">{{ badge }}</span>
      </span>
    </template>
    <NFlex class="mention-list" vertical :size="8">
      <NText v-if="showPending">{{ t("notifications.loading") }}</NText>
      <NText v-else-if="listFailed" type="error">{{ listError }}</NText>
      <template v-else>
        <NText v-if="items.length === 0" depth="3">{{ t("mentions.empty") }}</NText>
        <NFlex
          v-for="row in items"
          :key="row.id"
          justify="space-between"
          align="center"
          :wrap="false"
          :class="{ 'mention-row--link': mentionPermalink(row) != null }"
          @click="void onRowActivate(row)"
        >
          <NFlex class="mention-content" vertical :size="0">
            <NText v-if="row.readAt === null" type="primary">{{ row.title }}</NText>
            <NText v-else depth="3">{{ row.title }}</NText>
            <NText v-if="roomLine(row)" class="mention-meta" depth="3">#{{ roomLine(row) }}</NText>
            <NText class="mention-meta" depth="3">{{ formatDate(row.createdAt) }}</NText>
          </NFlex>
          <NButton
            v-if="row.readAt === null"
            quaternary
            circle
            size="small"
            :loading="markingId === row.id"
            :aria-label="t('notifications.markRead')"
            @click.stop="onMarkRead(row.id)"
          >
            <template #icon>
              <NIcon>
                <EyeIcon />
              </NIcon>
            </template>
          </NButton>
        </NFlex>
        <NText v-if="markError" type="error">{{ markError }}</NText>
        <NButton v-if="hasMore" block :loading="loadingMore" @click="loadMore">
          {{ t("mentions.more") }}
        </NButton>
      </template>
    </NFlex>
  </NPopover>
</template>

<style scoped>
.mention-trigger {
  position: relative;
  display: inline-flex;
}

.mention-count {
  position: absolute;
  top: -4px;
  right: -5px;
  box-sizing: border-box;
  min-width: 15px;
  padding: 0 3px;
  border-radius: 999px;
  background: #d03050;
  color: #fff;
  font-size: 10px;
  font-weight: 600;
  line-height: 15px;
  text-align: center;
  pointer-events: none;
}

.mention-list {
  width: 320px;
}

.mention-content {
  flex: 1;
  min-width: 0;
}

.mention-meta {
  font-size: 0.75rem;
  line-height: 1.4;
}

.mention-row--link {
  cursor: pointer;
  border-radius: 6px;
  padding: 4px 8px;
}

.mention-row--link:hover {
  background-color: color-mix(in srgb, currentColor 10%, transparent);
}
</style>
