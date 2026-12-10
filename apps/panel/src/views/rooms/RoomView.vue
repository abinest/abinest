<script setup lang="ts">
import { type MessageAuthor } from "@abinest/contracts";
import { type PanelRoomQuery } from "@abinest/plugin-sdk-panel";
import { BellIcon, BellOffIcon } from "@lucide/vue";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { NButton, NFlex, NIcon, NPopconfirm, NText, useMessage } from "naive-ui";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import { messagesApi } from "@/api/messages.api";
import { queryKeys } from "@/api/query-keys";
import { roomsApi } from "@/api/rooms.api";
import RoomCallButton from "@/components/call/RoomCallButton.vue";
import PageTitle from "@/components/page-title/PageTitle.vue";
import MessageStream from "@/components/rooms/MessageStream.vue";
import PluginRoomBody from "@/components/rooms/PluginRoomBody.vue";
import RoomHeader from "@/components/rooms/RoomHeader.vue";
import RoomPendingState from "@/components/rooms/RoomPendingState.vue";
import RoomRosterDrawer from "@/components/rooms/RoomRosterDrawer.vue";
import ThreadDetail from "@/components/rooms/ThreadDetail.vue";
import ThreadList from "@/components/rooms/ThreadList.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useNotificationNavError } from "@/composables/useNotificationNavError";
import { subscribeRoom, unsubscribeRoom } from "@/composables/useRealtimeSocket";
import { patchDirectories } from "@/lib/directory-cache";
import { normalizeError } from "@/lib/problem-detail";
import { applyRoomMute } from "@/lib/room-mute";
import { isSameRoomQuery, parseRoomQuery } from "@/lib/room-query";
import PluginSlot from "@/plugins/panel-plugins/PluginSlot.vue";

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const message = useMessage();
const queryClient = useQueryClient();
const { messageFor } = useErrorMessage();
const { navError } = useNotificationNavError();

const roomId = computed(() => String(route.params.roomId));
const focusMessageId = computed(() => {
  const id = route.params.messageId;
  return typeof id === "string" && id.length > 0 ? id : null;
});

// The previous object is kept so a plugin's watcher on `query` runs only on a real change.
const pluginQuery = computed<PanelRoomQuery>((previous) => {
  const next = parseRoomQuery(route.query);
  return previous && isSameRoomQuery(previous, next) ? previous : next;
});

const roomQuery = useQuery({
  queryKey: computed(() => queryKeys.rooms.detail(roomId.value)),
  queryFn: () => roomsApi.get(roomId.value),
});

const focusedQuery = useQuery({
  queryKey: computed(() => queryKeys.messages.detail(focusMessageId.value ?? "")),
  queryFn: () => messagesApi.get(focusMessageId.value ?? ""),
  enabled: computed(() => focusMessageId.value != null),
});

watch(
  () => focusedQuery.data.value,
  (message) => {
    if (!message || message.roomId === roomId.value) {
      return;
    }
    void router.replace({
      name: "room-message",
      params: { roomId: message.roomId, messageId: message.id },
    });
  },
);

const roomLost = computed(
  () => roomQuery.isError.value && normalizeError(roomQuery.error.value).code === "ROOM_NOT_FOUND",
);

// The cached room survives other refetch failures, but not the loss of access.
const room = computed(() => (roomLost.value ? null : (roomQuery.data.value ?? null)));

watch(
  roomLost,
  (lost) => {
    if (lost) {
      void unsubscribeRoom(roomId.value);
    }
  },
  { immediate: true },
);

const isLeft = computed(() => room.value?.leftAt != null);

watch(
  () => (room.value ? { id: room.value.id, left: isLeft.value } : null),
  (current, previous) => {
    if (!current || previous?.id !== current.id || previous.left === current.left) {
      return;
    }
    void (current.left ? unsubscribeRoom(current.id) : subscribeRoom(current.id));
    // The departure message, or everything posted while away, never arrived live.
    void queryClient.invalidateQueries({ queryKey: queryKeys.rooms.messages(current.id) });
    void queryClient.invalidateQueries({ queryKey: ["messages"] });
  },
);

const headerTitle = computed(() => {
  const current = room.value;
  if (!current) {
    return "";
  }
  if (current.kind === "PRIVATE") {
    return personLabel(current.otherUser);
  }
  return current.name;
});

const isStream = computed(() => {
  const kind = room.value?.kind;
  return kind === "CHAT" || kind === "PRIVATE" || kind === "GROUP";
});

const mentionsEnabled = computed(() => room.value?.kind !== "PRIVATE");

const commandsEnabled = computed(() => {
  const kind = room.value?.kind;
  return kind === "CHAT" || kind === "GROUP";
});

const isThreadRoom = computed(() => room.value?.kind === "ANNOUNCEMENT");

const isArchived = computed(() => room.value?.archivedAt != null);

const pagePending = computed(() => roomQuery.isPending.value);

const pageError = computed(() => {
  if (roomLost.value || (roomQuery.isError.value && !room.value)) {
    return messageFor(roomQuery.error.value);
  }
  return null;
});

const focusError = computed(() => {
  if (focusMessageId.value == null || !focusedQuery.isError.value) {
    return null;
  }
  return messageFor(focusedQuery.error.value);
});

const showRoom = computed(() => !pagePending.value && pageError.value == null);

const muteError = ref<string | null>(null);
const rosterOpen = ref(false);

const muteRoom = useMutation({
  mutationFn: (muted: boolean) => roomsApi.mute(roomId.value, { muted }),
  onSuccess: (next) => {
    muteError.value = null;
    queryClient.setQueryData(queryKeys.rooms.detail(next.id), next);
    patchDirectories(queryClient, (current) => applyRoomMute(current, next.id, next.mutedAt));
    message.success(next.mutedAt ? t("rooms.muted") : t("rooms.unmuted"));
  },
  onError: (error: unknown) => {
    muteError.value = messageFor(error);
  },
});

function toggleMute(): boolean {
  const current = room.value;
  if (!current || muteRoom.isPending.value) {
    return false;
  }
  muteError.value = null;
  muteRoom.mutate(current.mutedAt == null);
  return true;
}
const showsRoster = computed(() => {
  if (isLeft.value) {
    return false;
  }
  const kind = room.value?.kind;
  return kind === "GROUP" || kind === "ANNOUNCEMENT" || kind === "CHAT";
});

watch(roomId, () => {
  rosterOpen.value = false;
});

function personLabel(person: MessageAuthor | null): string {
  if (!person) {
    return "";
  }
  const name = person.name?.trim() ?? "";
  if (name.length > 0) {
    return name;
  }
  return person.email;
}
</script>

<template>
  <div class="room-view">
    <RoomHeader v-if="room" class="room-view-header" :room="room" @open-roster="rosterOpen = true">
      <template v-if="!isLeft" #actions>
        <NFlex align="center" :size="8" :wrap="false">
          <PluginSlot
            name="room.header.actions"
            :props="{ roomId: room.id, roomKind: room.kind, archived: room.archivedAt != null }"
          />
          <RoomCallButton
            v-if="room.kind === 'PRIVATE' || room.kind === 'GROUP'"
            :room-id="room.id"
            :room-kind="room.kind"
          />
          <NPopconfirm
            :positive-text="room.mutedAt ? t('rooms.unmute') : t('rooms.mute')"
            :negative-text="t('common.cancel')"
            @positive-click="toggleMute"
          >
            <template #trigger>
              <NButton
                quaternary
                circle
                :loading="muteRoom.isPending.value"
                :disabled="muteRoom.isPending.value"
                :aria-pressed="room.mutedAt != null"
                :aria-label="room.mutedAt ? t('rooms.unmute') : t('rooms.mute')"
              >
                <template #icon>
                  <NIcon>
                    <BellOffIcon v-if="room.mutedAt" />
                    <BellIcon v-else />
                  </NIcon>
                </template>
              </NButton>
            </template>
            <span class="room-mute-confirm">
              {{ room.mutedAt ? t("rooms.unmuteConfirm") : t("rooms.muteConfirm") }}
            </span>
          </NPopconfirm>
          <NText v-if="muteError" type="error">{{ muteError }}</NText>
        </NFlex>
      </template>
    </RoomHeader>
    <PageTitle v-else-if="headerTitle" :title="headerTitle" />
    <RoomPendingState v-if="pagePending" class="room-view-pending" />
    <NText v-else-if="pageError" type="error">{{ pageError }}</NText>
    <NText v-if="navError" type="error">{{ navError }}</NText>
    <NText v-if="focusError" type="error">{{ focusError }}</NText>
    <MessageStream
      v-if="showRoom && isStream && !focusError"
      class="room-view-stream"
      :room-id="roomId"
      :read-only="isArchived || isLeft"
      :focus-message-id="focusMessageId"
      :mentions-enabled="mentionsEnabled"
      :commands-enabled="commandsEnabled"
      :room-kind="room?.kind ?? null"
    />
    <ThreadDetail
      v-else-if="showRoom && isThreadRoom && !focusError && focusedQuery.data.value"
      class="room-view-threads"
      :room-id="roomId"
      :read-only="isArchived"
      :focus-message="focusedQuery.data.value"
    />
    <RoomPendingState
      v-else-if="showRoom && isThreadRoom && !focusError && focusMessageId != null"
      class="room-view-threads"
      variant="replies"
    />
    <ThreadList
      v-else-if="showRoom && isThreadRoom && !focusError"
      class="room-view-threads"
      :room-id="roomId"
      :read-only="isArchived"
    />
    <PluginRoomBody
      v-else-if="showRoom && room?.kind === 'PLUGIN' && room.plugin"
      class="room-view-plugin"
      :room-id="room.id"
      :plugin="room.plugin"
      :archived="isArchived"
      :query="pluginQuery"
    />
    <RoomRosterDrawer v-if="showsRoster && room" v-model:show="rosterOpen" :room="room" />
  </div>
</template>

<style scoped>
.room-view {
  position: relative;
  isolation: isolate;
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
  --room-pattern-strength: 4%;
}

/* Dark lines on a light surface read fainter than light lines on a dark one at the same alpha. */
:root[data-theme="dark"] .room-view {
  --room-pattern-strength: 2%;
}

.room-view::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background: color-mix(in srgb, var(--text-color-base) var(--room-pattern-strength), transparent);
  mask: url("@/assets/honeycomb-pattern.svg") 0 0 / 69.28px 120px repeat;
}

/* The composers also render inside thread cards, where the card colour must stay. */
.room-view-header,
.room-view-stream :deep(.message-composer),
.room-view-threads > :deep(.thread-composer),
.room-view-threads > :deep(.thread-list-post) {
  background: var(--body-color);
}

.room-view-pending,
.room-view-stream,
.room-view-threads,
.room-view-plugin {
  flex: 1;
  min-height: 0;
}

.room-view-stream {
  overflow: hidden;
}

.room-view-threads {
  overflow-x: hidden;
  overflow-y: auto;
}

.room-mute-confirm {
  display: block;
  max-width: 16rem;
  line-height: 1.45;
}

.room-view-stream :deep(.message-stream-scroller),
.room-view-threads {
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--text-color-2) 25%, transparent) transparent;
}

.room-view-stream :deep(.message-stream-scroller)::-webkit-scrollbar,
.room-view-threads::-webkit-scrollbar {
  width: 5px;
  height: 5px;
}

.room-view-stream :deep(.message-stream-scroller)::-webkit-scrollbar-track,
.room-view-threads::-webkit-scrollbar-track {
  margin-block: 4px;
  background: transparent;
}

.room-view-stream :deep(.message-stream-scroller)::-webkit-scrollbar-thumb,
.room-view-threads::-webkit-scrollbar-thumb {
  border-radius: 5px;
  background-color: color-mix(in srgb, var(--text-color-2) 25%, transparent);
}

.room-view-stream :deep(.message-stream-scroller)::-webkit-scrollbar-thumb:hover,
.room-view-threads::-webkit-scrollbar-thumb:hover {
  background-color: color-mix(in srgb, var(--text-color-2) 40%, transparent);
}

.room-view-stream :deep(.message-stream-scroller)::-webkit-scrollbar-thumb:active,
.room-view-threads::-webkit-scrollbar-thumb:active {
  background-color: color-mix(in srgb, var(--text-color-2) 52%, transparent);
}

.room-view-stream :deep(.message-stream-scroller)::-webkit-scrollbar-corner,
.room-view-threads::-webkit-scrollbar-corner {
  background: transparent;
}
</style>
