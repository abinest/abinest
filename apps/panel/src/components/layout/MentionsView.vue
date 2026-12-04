<script setup lang="ts">
import { MESSAGE_MENTIONED_NOTIFICATION_TYPE, type Notification } from "@abinest/contracts";
import { EyeIcon } from "@lucide/vue";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/vue-query";
import { NButton, NIcon, NText } from "naive-ui";
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import { notificationsApi } from "@/api/notifications.api";
import { queryKeys } from "@/api/query-keys";
import SidebarViewFrame from "@/components/layout/directory/SidebarViewFrame.vue";
import { useDirectoryQuery } from "@/composables/useDirectoryQuery";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useMentionUnread } from "@/composables/useMentionUnread";
import { useNotificationNavError } from "@/composables/useNotificationNavError";
import { mentionRoomLabel } from "@/lib/mention-room-label";
import { listNotificationPage } from "@/lib/notification-list";

interface Permalink {
  roomId: string;
  messageId: string;
}

const emit = defineEmits<{ navigate: [] }>();

const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const queryClient = useQueryClient();
const { messageFor } = useErrorMessage();
const { navError } = useNotificationNavError();
// Hidden rooms are included because a mention may come from a group archived afterwards.
// Never stale by age: switching views must not reload the directory, invalidation still does.
const directoryQuery = useDirectoryQuery(true, { staleTime: Number.POSITIVE_INFINITY });
const { query: unreadQuery } = useMentionUnread();

const markingId = ref<string | null>(null);
const markError = ref<string | null>(null);
let activations = 0;

const listQuery = useInfiniteQuery({
  queryKey: queryKeys.notifications.mentions.list,
  queryFn: ({ pageParam }) =>
    listNotificationPage({ cursor: pageParam, type: MESSAGE_MENTIONED_NOTIFICATION_TYPE }),
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  refetchInterval: 60_000,
  refetchOnMount: "always",
});

onMounted(() => {
  void unreadQuery.refetch();
});

const rows = computed(() =>
  (listQuery.data.value?.pages.flatMap((page) => page.data) ?? []).map((row) => {
    const permalink = permalinkOf(row);
    return { row, permalink, selected: permalink !== null && isOpenRoute(permalink) };
  }),
);

const showPending = computed(
  () => listQuery.isPending.value && rows.value.length === 0 && !listQuery.isError.value,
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

function permalinkOf(row: Notification): Permalink | null {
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

function isOpenRoute(permalink: Permalink): boolean {
  return (
    route.name === "room-message" &&
    route.params.roomId === permalink.roomId &&
    route.params.messageId === permalink.messageId
  );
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

async function onRowActivate(row: Notification, permalink: Permalink | null): Promise<void> {
  if (!permalink) {
    return;
  }
  const activation = ++activations;
  emit("navigate");
  navError.value = null;
  if (row.readAt == null) {
    try {
      await notificationsApi.markRead(row.id);
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    } catch (error) {
      if (activation === activations) {
        navError.value = messageFor(error);
      }
    }
  }
  // The view stays open, so a slow mark must not override a later activation.
  if (activation !== activations) {
    return;
  }
  void router.push({ name: "room-message", params: { ...permalink } });
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(locale.value, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
</script>

<template>
  <SidebarViewFrame :title="t('sidebar.views.mentions')">
    <NText v-if="showPending" class="mention-note" depth="3">
      {{ t("notifications.loading") }}
    </NText>
    <NText v-else-if="listQuery.isError.value" class="mention-note" type="error">
      {{ messageFor(listQuery.error.value) }}
    </NText>
    <div v-else class="mention-list">
      <NText v-if="rows.length === 0" class="mention-note" depth="3">
        {{ t("mentions.empty") }}
      </NText>
      <ul v-else class="mention-rows">
        <li
          v-for="{ row, permalink, selected } in rows"
          :key="row.id"
          class="mention-row"
          :class="{ 'mention-row--link': permalink, 'mention-row--selected': selected }"
        >
          <component
            :is="permalink ? 'button' : 'div'"
            class="mention-row-main"
            :type="permalink ? 'button' : undefined"
            :aria-current="selected ? 'true' : undefined"
            @click="void onRowActivate(row, permalink)"
          >
            <NText v-if="row.readAt === null" class="mention-title" type="primary">
              {{ row.title }}
            </NText>
            <NText v-else class="mention-title" depth="3">{{ row.title }}</NText>
            <NText v-if="roomLine(row)" class="mention-meta" depth="3">#{{ roomLine(row) }}</NText>
            <NText class="mention-meta" depth="3">{{ formatDate(row.createdAt) }}</NText>
          </component>
          <NButton
            v-if="row.readAt === null"
            class="mention-eye"
            quaternary
            circle
            size="small"
            :loading="markingId === row.id"
            :aria-label="t('notifications.markRead')"
            @click="markRead.mutate(row.id)"
          >
            <template #icon>
              <NIcon>
                <EyeIcon />
              </NIcon>
            </template>
          </NButton>
        </li>
      </ul>
      <NText v-if="markError" class="mention-note" type="error">{{ markError }}</NText>
      <NButton
        v-if="listQuery.hasNextPage.value"
        class="mention-more"
        block
        size="small"
        :loading="listQuery.isFetchingNextPage.value"
        @click="void listQuery.fetchNextPage()"
      >
        {{ t("mentions.more") }}
      </NButton>
    </div>
  </SidebarViewFrame>
</template>

<style scoped>
.mention-note {
  display: block;
  padding: 8px 16px;
  font-size: 13px;
}

.mention-list {
  padding: 4px 8px 8px;
}

.mention-list .mention-note {
  padding-inline: 8px;
}

.mention-rows {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.mention-row {
  display: flex;
  align-items: center;
  gap: 4px;
  padding-inline-end: 4px;
  border-radius: var(--dir-radius, 6px);
  transition: background-color 120ms ease-out;
}

.mention-row--link:hover {
  background: var(--hover-color);
}

.mention-row--selected,
.mention-row--selected:hover {
  background: color-mix(in srgb, var(--primary-color) 14%, transparent);
}

.mention-row-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  margin: 0;
  padding: 6px 8px;
  border: 0;
  border-radius: var(--dir-radius, 6px);
  background: transparent;
  font: inherit;
  text-align: start;
  overflow-wrap: anywhere;
}

button.mention-row-main {
  cursor: pointer;
}

.mention-row-main:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: -2px;
}

.mention-title {
  font-size: 13px;
  line-height: 1.4;
}

.mention-meta {
  font-size: 12px;
  line-height: 1.4;
}

.mention-eye {
  flex-shrink: 0;
}

.mention-more {
  margin-top: 4px;
}

@media (prefers-reduced-motion: reduce) {
  .mention-row {
    transition: none;
  }
}
</style>
