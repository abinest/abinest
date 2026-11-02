<script setup lang="ts">
import { MESSAGE_MENTIONED_NOTIFICATION_TYPE, type Notification } from "@app/contracts";
import { BellIcon, EyeIcon } from "@lucide/vue";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/vue-query";
import { AxiosError } from "axios";
import { NBadge, NButton, NFlex, NIcon, NPopover, NTabPane, NTabs, NText } from "naive-ui";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import { notificationsApi } from "@/api/notifications.api";
import { queryKeys } from "@/api/query-keys";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useNotificationNavError } from "@/composables/useNotificationNavError";

const PAGE_SIZE = 10;

const { t, locale } = useI18n();
const router = useRouter();
const queryClient = useQueryClient();
const { messageFor } = useErrorMessage();
const { navError } = useNotificationNavError();

const open = ref(false);
const tab = ref("unread");
const choosing = ref(false);
const choiceSettled = ref(false);
const markingId = ref<string | null>(null);
const markError = ref<string | null>(null);

/** A missing list route still answers 404. The global filter sends `NOT_FOUND`. */
function isUnavailableList(error: unknown): boolean {
  return error instanceof AxiosError && error.response?.status === 404;
}

async function listPage(unread: boolean, cursor: string | undefined) {
  try {
    return await notificationsApi.list({ limit: PAGE_SIZE, cursor, unread });
  } catch (error) {
    if (isUnavailableList(error)) {
      return { data: [], nextCursor: null, hasMore: false };
    }
    throw error;
  }
}

const unreadQuery = useInfiniteQuery({
  queryKey: queryKeys.notifications.unread,
  queryFn: ({ pageParam }) => listPage(true, pageParam),
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  refetchInterval: 60_000,
});

const readQuery = useInfiniteQuery({
  queryKey: queryKeys.notifications.read,
  queryFn: ({ pageParam }) => listPage(false, pageParam),
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
});

const activeQuery = computed(() => (tab.value === "read" ? readQuery : unreadQuery));

const items = computed(
  () => activeQuery.value.data.value?.pages.flatMap((page) => page.data) ?? [],
);

const hasMore = computed(() => activeQuery.value.hasNextPage.value);

const loadingMore = computed(() => activeQuery.value.isFetchingNextPage.value);

const listFailed = computed(() => activeQuery.value.isError.value);

const listError = computed(() =>
  listFailed.value ? messageFor(activeQuery.value.error.value) : "",
);

const showPending = computed(() => choosing.value && items.value.length === 0 && !listFailed.value);

const emptyText = computed(() =>
  tab.value === "read" ? t("notifications.emptyRead") : t("notifications.emptyUnread"),
);

const badge = computed(() => {
  const first = unreadQuery.data.value?.pages[0];
  if (!first || first.data.length === 0) {
    return null;
  }
  return first.hasMore ? "10+" : String(first.data.length);
});

function chooseTab(): void {
  if (!open.value || choiceSettled.value) {
    choosing.value = false;
    return;
  }
  if (unreadQuery.isError.value) {
    tab.value = "unread";
  } else {
    const count = unreadQuery.data.value?.pages[0]?.data.length ?? 0;
    tab.value = count > 0 ? "unread" : "read";
  }
  choiceSettled.value = true;
  choosing.value = false;
}

watch(open, (isOpen, wasOpen) => {
  if (!isOpen) {
    choiceSettled.value = false;
    choosing.value = false;
    markError.value = null;
    return;
  }
  if (wasOpen) {
    return;
  }
  const cachedCount = unreadQuery.data.value?.pages[0]?.data.length;
  if (cachedCount === undefined) {
    choosing.value = true;
  } else {
    tab.value = cachedCount > 0 ? "unread" : "read";
  }
  void unreadQuery.refetch().then(() => {
    chooseTab();
  });
  void readQuery.refetch();
});

const markRead = useMutation({
  mutationFn: (id: string) => notificationsApi.markRead(id),
  onMutate: (id) => {
    markingId.value = id;
    markError.value = null;
  },
  onSuccess: () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.unread });
    void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.read });
  },
  onError: (error) => {
    markError.value = messageFor(error);
  },
  onSettled: () => {
    markingId.value = null;
  },
});

function onTabChange(value: string | number): void {
  choiceSettled.value = true;
  tab.value = String(value);
}

function onMarkRead(id: string): void {
  choiceSettled.value = true;
  markRead.mutate(id);
}

function loadMore(): void {
  void activeQuery.value.fetchNextPage();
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

async function onRowActivate(row: Notification): Promise<void> {
  const permalink = mentionPermalink(row);
  if (!permalink) {
    return;
  }
  open.value = false;
  navError.value = null;
  if (row.readAt == null) {
    try {
      await notificationsApi.markRead(row.id);
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.unread });
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.read });
    } catch (error) {
      navError.value = messageFor(error);
    }
  }
  void router.push({
    name: "room-message",
    params: { roomId: permalink.roomId, messageId: permalink.messageId },
  });
}

function rowTitle(row: Notification): string {
  const project = row.data?.projectName;
  const email = row.data?.joinedUserEmail;
  if (
    row.type === "project.member_joined" &&
    typeof project === "string" &&
    project.length > 0 &&
    typeof email === "string" &&
    email.length > 0
  ) {
    return t("notifications.memberJoined", { email, project });
  }
  return row.title;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(locale.value, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
</script>

<template>
  <NPopover v-model:show="open" trigger="click" placement="top-end">
    <template #trigger>
      <NBadge :value="badge ?? 0" :show="badge !== null">
        <NButton quaternary :aria-label="t('notifications.open')" circle>
          <template #icon>
            <NIcon>
              <BellIcon />
            </NIcon>
          </template>
        </NButton>
      </NBadge>
    </template>
    <NFlex class="notification-list" vertical :size="8">
      <NTabs :value="tab" type="line" size="small" @update:value="onTabChange">
        <NTabPane name="unread">
          <template #tab>{{ t("notifications.unread") }}</template>
        </NTabPane>
        <NTabPane name="read">
          <template #tab>{{ t("notifications.read") }}</template>
        </NTabPane>
      </NTabs>
      <NText v-if="showPending">{{ t("notifications.loading") }}</NText>
      <NText v-else-if="listFailed" type="error">{{ listError }}</NText>
      <template v-else>
        <NText v-if="items.length === 0" depth="3">{{ emptyText }}</NText>
        <NFlex
          v-for="row in items"
          :key="row.id"
          justify="space-between"
          align="center"
          :wrap="false"
          :class="{ 'notification-row--link': mentionPermalink(row) != null }"
          @click="void onRowActivate(row)"
        >
          <NFlex class="notification-content" vertical :size="0">
            <NText>{{ rowTitle(row) }}</NText>
            <NText depth="3">{{ formatDate(row.createdAt) }}</NText>
          </NFlex>
          <NButton
            v-if="tab === 'unread' && row.readAt === null"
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
          {{ t("notifications.more") }}
        </NButton>
      </template>
    </NFlex>
  </NPopover>
</template>

<style scoped>
.notification-list {
  width: 320px;
}

.notification-content {
  flex: 1;
  min-width: 0;
}

.notification-row--link {
  cursor: pointer;
}
</style>
