<script setup lang="ts">
import {
  CALL_MISSED_NOTIFICATION_TYPE,
  MESSAGE_MENTIONED_NOTIFICATION_TYPE,
  type Notification,
} from "@abinest/contracts";
import { EyeIcon } from "@lucide/vue";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/vue-query";
import { NButton, NEmpty, NIcon, NSpin, NTabPane, NTabs, NText } from "naive-ui";
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";

import { notificationsApi } from "@/api/notifications.api";
import { queryKeys } from "@/api/query-keys";
import SidebarViewFrame from "@/components/layout/directory/SidebarViewFrame.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useNotificationUnread } from "@/composables/useNotificationUnread";
import { listNotificationPage } from "@/lib/notification-list";

const { t, locale } = useI18n();
const queryClient = useQueryClient();
const { messageFor } = useErrorMessage();
const { query: unreadQuery } = useNotificationUnread();

const tab = ref("unread");
const choosing = ref(true);
const markingId = ref<string | null>(null);
const markError = ref<string | null>(null);
// A tab click or a mark made before the unread list settles outranks the automatic choice.
let choiceSettled = false;

const readQuery = useInfiniteQuery({
  queryKey: queryKeys.notifications.bell.read,
  queryFn: ({ pageParam }) =>
    listNotificationPage({
      cursor: pageParam,
      unread: false,
      excludeType: MESSAGE_MENTIONED_NOTIFICATION_TYPE,
    }),
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  refetchOnMount: "always",
});

onMounted(() => {
  void unreadQuery.refetch().then(({ data, isError }) => {
    if (!choiceSettled && !isError) {
      tab.value = (data?.pages[0]?.data.length ?? 0) > 0 ? "unread" : "read";
    }
    choiceSettled = true;
    choosing.value = false;
  });
});

const activeQuery = computed(() => (tab.value === "read" ? readQuery : unreadQuery));

const items = computed(
  () => activeQuery.value.data.value?.pages.flatMap((page) => page.data) ?? [],
);

const listFailed = computed(() => activeQuery.value.isError.value);

// An empty list is not shown while choosing, since the choice may still move to the other tab.
const showPending = computed(
  () =>
    items.value.length === 0 &&
    !listFailed.value &&
    (choosing.value || activeQuery.value.isPending.value),
);

const emptyText = computed(() =>
  tab.value === "read" ? t("notifications.emptyRead") : t("notifications.emptyUnread"),
);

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
  choiceSettled = true;
  tab.value = String(value);
}

function onMarkRead(id: string): void {
  choiceSettled = true;
  markRead.mutate(id);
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
  <SidebarViewFrame :title="t('sidebar.views.notifications')">
    <div class="notification-tabs">
      <NTabs :value="tab" type="line" size="small" @update:value="onTabChange">
        <NTabPane name="unread">
          <template #tab>{{ t("notifications.unread") }}</template>
        </NTabPane>
        <NTabPane name="read">
          <template #tab>{{ t("notifications.read") }}</template>
        </NTabPane>
      </NTabs>
    </div>
    <div class="notification-items">
      <div v-if="showPending" class="notification-state">
        <NSpin size="small" />
        <NText depth="3">{{ t("notifications.loading") }}</NText>
      </div>
      <div v-else-if="listFailed" class="notification-state">
        <NText type="error">{{ messageFor(activeQuery.error.value) }}</NText>
      </div>
      <NEmpty
        v-else-if="items.length === 0"
        class="notification-state"
        size="small"
        :description="emptyText"
      />
      <ul v-else class="notification-rows">
        <li v-for="row in items" :key="row.id" class="notification-row">
          <div class="notification-content">
            <NText class="notification-title">{{ rowTitle(row) }}</NText>
            <NText class="notification-date" depth="3">{{ formatDate(row.createdAt) }}</NText>
          </div>
          <NButton
            v-if="tab === 'unread' && row.readAt === null"
            class="notification-eye"
            quaternary
            circle
            size="small"
            :loading="markingId === row.id"
            :aria-label="t('notifications.markRead')"
            @click="onMarkRead(row.id)"
          >
            <template #icon>
              <NIcon>
                <EyeIcon />
              </NIcon>
            </template>
          </NButton>
        </li>
      </ul>
      <NText v-if="markError" class="notification-error" type="error">{{ markError }}</NText>
      <NButton
        v-if="activeQuery.hasNextPage.value"
        class="notification-more"
        block
        size="small"
        :loading="activeQuery.isFetchingNextPage.value"
        @click="void activeQuery.fetchNextPage()"
      >
        {{ t("notifications.more") }}
      </NButton>
    </div>
  </SidebarViewFrame>
</template>

<style scoped>
.notification-tabs {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: 0 16px;
  background: var(--card-color);
}

.notification-items {
  padding: 4px 8px 8px;
}

.notification-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 128px;
  padding: 20px 12px;
  text-align: center;
}

.notification-rows {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.notification-row {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 4px 6px 8px;
  border-radius: var(--dir-radius, 6px);
  transition: background-color 120ms ease-out;
}

.notification-row:hover,
.notification-row:focus-within {
  background: var(--hover-color);
}

.notification-content {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  overflow-wrap: anywhere;
}

.notification-title {
  font-size: 13px;
  line-height: 1.4;
}

.notification-date {
  font-size: 12px;
  line-height: 1.4;
}

.notification-eye {
  flex-shrink: 0;
}

.notification-error {
  display: block;
  padding: 8px;
  font-size: 13px;
}

.notification-more {
  margin-top: 4px;
}

@media (prefers-reduced-motion: reduce) {
  .notification-row {
    transition: none;
  }
}
</style>
