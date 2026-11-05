<script setup lang="ts">
import { type MessageAuthor } from "@app/contracts";
import { useQuery } from "@tanstack/vue-query";
import { NText } from "naive-ui";
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import { messagesApi } from "@/api/messages.api";
import { queryKeys } from "@/api/query-keys";
import { roomsApi } from "@/api/rooms.api";
import PageTitle from "@/components/page-title/PageTitle.vue";
import MessageStream from "@/components/rooms/MessageStream.vue";
import RoomHeader from "@/components/rooms/RoomHeader.vue";
import RoomPendingState from "@/components/rooms/RoomPendingState.vue";
import RoomRosterDrawer from "@/components/rooms/RoomRosterDrawer.vue";
import ThreadDetail from "@/components/rooms/ThreadDetail.vue";
import ThreadList from "@/components/rooms/ThreadList.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useNotificationNavError } from "@/composables/useNotificationNavError";

const route = useRoute();
const router = useRouter();
const { messageFor } = useErrorMessage();
const { navError } = useNotificationNavError();

const roomId = computed(() => String(route.params.roomId));
const focusMessageId = computed(() => {
  const id = route.params.messageId;
  return typeof id === "string" && id.length > 0 ? id : null;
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

const headerTitle = computed(() => {
  const room = roomQuery.data.value;
  if (!room) {
    return "";
  }
  if (room.kind === "PRIVATE") {
    return personLabel(room.otherUser);
  }
  return room.name;
});

const isStream = computed(() => {
  const kind = roomQuery.data.value?.kind;
  return kind === "CHAT" || kind === "PRIVATE" || kind === "GROUP";
});

const mentionsEnabled = computed(() => roomQuery.data.value?.kind !== "PRIVATE");

const isThreadRoom = computed(() => roomQuery.data.value?.kind === "ANNOUNCEMENT");

const isArchived = computed(() => roomQuery.data.value?.archivedAt != null);

const pagePending = computed(() => roomQuery.isPending.value);

const pageError = computed(() => {
  if (roomQuery.isError.value) {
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

const room = computed(() => roomQuery.data.value ?? null);
const rosterOpen = ref(false);
const showsRoster = computed(() => {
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
    <RoomHeader v-if="room" :room="room" @open-roster="rosterOpen = true" />
    <PageTitle v-else-if="headerTitle" :title="headerTitle" />
    <RoomPendingState v-if="pagePending" class="room-view-pending" />
    <NText v-else-if="pageError" type="error">{{ pageError }}</NText>
    <NText v-if="navError" type="error">{{ navError }}</NText>
    <NText v-if="focusError" type="error">{{ focusError }}</NText>
    <MessageStream
      v-if="showRoom && isStream && !focusError"
      class="room-view-stream"
      :room-id="roomId"
      :read-only="isArchived"
      :focus-message-id="focusMessageId"
      :mentions-enabled="mentionsEnabled"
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
    <RoomRosterDrawer v-if="showsRoster && room" v-model:show="rosterOpen" :room="room" />
  </div>
</template>

<style scoped>
.room-view {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
}

.room-view-pending,
.room-view-stream,
.room-view-threads {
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

.room-view-stream :deep(.message-stream-scroller),
.room-view-threads {
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--n-text-color) 25%, transparent) transparent;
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
  background-color: color-mix(in srgb, var(--n-text-color) 25%, transparent);
}

.room-view-stream :deep(.message-stream-scroller)::-webkit-scrollbar-thumb:hover,
.room-view-threads::-webkit-scrollbar-thumb:hover {
  background-color: color-mix(in srgb, var(--n-text-color) 40%, transparent);
}

.room-view-stream :deep(.message-stream-scroller)::-webkit-scrollbar-thumb:active,
.room-view-threads::-webkit-scrollbar-thumb:active {
  background-color: color-mix(in srgb, var(--n-text-color) 52%, transparent);
}

.room-view-stream :deep(.message-stream-scroller)::-webkit-scrollbar-corner,
.room-view-threads::-webkit-scrollbar-corner {
  background: transparent;
}
</style>
