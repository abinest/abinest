<script setup lang="ts">
import {
  CALL_MISSED_NOTIFICATION_TYPE,
  MESSAGE_MENTIONED_NOTIFICATION_TYPE,
  type Notification,
} from "@abinest/contracts";
import { BellIcon, EyeIcon } from "@lucide/vue";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/vue-query";
import { AxiosError } from "axios";
import {
  NBadge,
  NButton,
  NEmpty,
  NFlex,
  NIcon,
  NPopover,
  NSpin,
  NTabPane,
  NTabs,
  NTag,
  NText,
} from "naive-ui";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import { notificationsApi } from "@/api/notifications.api";
import { queryKeys } from "@/api/query-keys";
import { useErrorMessage } from "@/composables/useErrorMessage";

const PAGE_SIZE = 10;

const { t, locale } = useI18n();
const queryClient = useQueryClient();
const { messageFor } = useErrorMessage();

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
    return await notificationsApi.list({
      limit: PAGE_SIZE,
      cursor,
      unread,
      excludeType: MESSAGE_MENTIONED_NOTIFICATION_TYPE,
    });
  } catch (error) {
    if (isUnavailableList(error)) {
      return { data: [], nextCursor: null, hasMore: false };
    }
    throw error;
  }
}

const unreadQuery = useInfiniteQuery({
  queryKey: queryKeys.notifications.bell.unread,
  queryFn: ({ pageParam }) => listPage(true, pageParam),
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  refetchInterval: 60_000,
});

const readQuery = useInfiniteQuery({
  queryKey: queryKeys.notifications.bell.read,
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
    void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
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
  const callerEmail = row.data?.callerEmail;
  if (
    row.type === CALL_MISSED_NOTIFICATION_TYPE &&
    typeof callerEmail === "string" &&
    callerEmail.length > 0
  ) {
    const callerName = row.data?.callerName;
    const name = typeof callerName === "string" && callerName.length > 0 ? callerName : callerEmail;
    const group = row.data?.roomName;
    if (row.data?.roomKind === "GROUP" && typeof group === "string" && group.length > 0) {
      return t("notifications.callMissedGroup", { name, group });
    }
    return t("notifications.callMissed", { name });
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
  <NPopover v-model:show="open" trigger="click" placement="top-end" :show-arrow="false">
    <template #trigger>
      <NBadge class="notification-trigger-badge" :value="badge ?? 0" :show="badge !== null">
        <NButton
          class="notification-trigger"
          :class="{ 'notification-trigger--open': open }"
          quaternary
          :aria-label="t('notifications.open')"
          aria-haspopup="dialog"
          :aria-expanded="open"
        >
          <template #icon>
            <NIcon>
              <BellIcon />
            </NIcon>
          </template>
        </NButton>
      </NBadge>
    </template>
    <NFlex class="notification-panel" vertical :size="0">
      <NFlex class="notification-header" align="center" justify="space-between" :wrap="false">
        <NText strong>{{ t("notifications.open") }}</NText>
        <NTag v-if="badge !== null" size="small" :bordered="false">
          {{ badge }} · {{ t("notifications.unread") }}
        </NTag>
      </NFlex>
      <NTabs
        class="notification-tabs"
        :value="tab"
        type="line"
        size="small"
        @update:value="onTabChange"
      >
        <NTabPane name="unread">
          <template #tab>{{ t("notifications.unread") }}</template>
        </NTabPane>
        <NTabPane name="read">
          <template #tab>{{ t("notifications.read") }}</template>
        </NTabPane>
      </NTabs>
      <div class="notification-items" :role="items.length > 0 ? 'list' : undefined">
        <NFlex
          v-if="showPending"
          class="notification-state"
          vertical
          align="center"
          justify="center"
          :size="8"
        >
          <NSpin size="small" />
          <NText depth="3">{{ t("notifications.loading") }}</NText>
        </NFlex>
        <NFlex
          v-else-if="listFailed"
          class="notification-state"
          vertical
          align="center"
          justify="center"
        >
          <NText type="error">{{ listError }}</NText>
        </NFlex>
        <NEmpty
          v-else-if="items.length === 0"
          class="notification-state"
          size="small"
          :description="emptyText"
        />
        <NFlex
          v-for="row in items"
          v-else
          :key="row.id"
          class="notification-row"
          justify="space-between"
          align="center"
          :wrap="false"
          role="listitem"
        >
          <NFlex class="notification-content" vertical :size="0">
            <NText class="notification-title">{{ rowTitle(row) }}</NText>
            <NText class="notification-date" depth="3">{{ formatDate(row.createdAt) }}</NText>
          </NFlex>
          <NButton
            v-if="tab === 'unread' && row.readAt === null"
            class="notification-action"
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
        <NText v-if="markError" class="notification-error" type="error">{{ markError }}</NText>
        <NButton
          v-if="hasMore"
          class="notification-more"
          block
          size="small"
          :loading="loadingMore"
          @click="loadMore"
        >
          {{ t("notifications.more") }}
        </NButton>
      </div>
    </NFlex>
  </NPopover>
</template>

<style scoped>
.notification-trigger {
  width: 36px;
  height: 36px;
  border-radius: 6px;
  transition: background-color 160ms ease-out;
}

.notification-trigger--open {
  background-color: color-mix(in srgb, var(--primary-color) 10%, transparent);
}

.notification-panel {
  width: min(344px, calc(100vw - 24px));
}

.notification-header {
  padding: 12px 14px 4px;
}

.notification-tabs {
  padding: 0 14px;
}

.notification-items {
  max-height: min(420px, calc(100vh - 220px));
  overflow-y: auto;
  padding: 6px;
  scrollbar-color: color-mix(in srgb, var(--primary-color) 28%, transparent) transparent;
  scrollbar-width: thin;
}

.notification-state {
  min-height: 128px;
  padding: 20px 12px;
  text-align: center;
}

.notification-row {
  padding: 9px 8px;
  border-radius: var(--border-radius);
  transition: background-color 140ms ease-out;
}

.notification-row:hover,
.notification-row:focus-within {
  background-color: color-mix(in srgb, var(--primary-color) 7%, transparent);
}

.notification-content {
  flex: 1;
  min-width: 0;
}

.notification-title {
  line-height: 1.4;
}

.notification-date {
  margin-top: 3px;
  font-size: 12px;
  line-height: 1.3;
}

.notification-action {
  flex-shrink: 0;
  margin-inline-start: 8px;
}

.notification-error {
  display: block;
  padding: 8px;
}

.notification-more {
  margin-top: 4px;
}
</style>
