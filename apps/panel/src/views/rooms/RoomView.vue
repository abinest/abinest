<script setup lang="ts">
import { type MessageAuthor } from "@app/contracts";
import { useQuery } from "@tanstack/vue-query";
import { NText } from "naive-ui";
import { computed, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import { messagesApi } from "@/api/messages.api";
import { queryKeys } from "@/api/query-keys";
import { roomsApi } from "@/api/rooms.api";
import PageTitle from "@/components/page-title/PageTitle.vue";
import MessageStream from "@/components/rooms/MessageStream.vue";
import ThreadList from "@/components/rooms/ThreadList.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useNotificationNavError } from "@/composables/useNotificationNavError";

const { t } = useI18n();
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

const isThreadRoom = computed(() => roomQuery.data.value?.kind === "ANNOUNCEMENT");

const isArchived = computed(() => roomQuery.data.value?.archivedAt != null);

const pagePending = computed(
  () => roomQuery.isPending.value || (focusMessageId.value != null && focusedQuery.isPending.value),
);

const pageError = computed(() => {
  if (roomQuery.isError.value) {
    return messageFor(roomQuery.error.value);
  }
  if (focusMessageId.value != null && focusedQuery.isError.value) {
    return messageFor(focusedQuery.error.value);
  }
  return null;
});

const showRoom = computed(
  () =>
    !pagePending.value &&
    pageError.value == null &&
    (focusMessageId.value == null || focusedQuery.isSuccess.value),
);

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
    <PageTitle v-if="headerTitle" :title="headerTitle" />
    <NText v-if="pagePending" depth="3">{{ t("common.loading") }}</NText>
    <NText v-else-if="pageError" type="error">{{ pageError }}</NText>
    <NText v-if="navError" type="error">{{ navError }}</NText>
    <MessageStream
      v-if="showRoom && isStream"
      class="room-view-stream"
      :room-id="roomId"
      :read-only="isArchived"
      :focus-message-id="focusMessageId"
    />
    <ThreadList
      v-else-if="showRoom && isThreadRoom"
      class="room-view-threads"
      :room-id="roomId"
      :read-only="isArchived"
      :focus-message-id="focusMessageId"
    />
  </div>
</template>

<style scoped>
.room-view {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 16px;
  min-height: 0;
}

.room-view-stream,
.room-view-threads {
  flex: 1;
  min-height: 0;
}

.room-view-stream {
  overflow: hidden;
}

.room-view-threads {
  overflow: auto;
}
</style>
