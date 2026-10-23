<script setup lang="ts">
import { type MessageAuthor } from "@app/contracts";
import { useQuery } from "@tanstack/vue-query";
import { NFlex, NText } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";

import { queryKeys } from "@/api/query-keys";
import { roomsApi } from "@/api/rooms.api";
import PageTitle from "@/components/page-title/PageTitle.vue";
import MessageStream from "@/components/rooms/MessageStream.vue";
import ThreadList from "@/components/rooms/ThreadList.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";

const { t } = useI18n();
const route = useRoute();
const { messageFor } = useErrorMessage();

const roomId = computed(() => String(route.params.roomId));

const roomQuery = useQuery({
  queryKey: computed(() => queryKeys.rooms.detail(roomId.value)),
  queryFn: () => roomsApi.get(roomId.value),
});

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
  <NFlex vertical :size="16">
    <PageTitle v-if="headerTitle" :title="headerTitle" />
    <NText v-if="roomQuery.isPending.value" depth="3">{{ t("common.loading") }}</NText>
    <NText v-else-if="roomQuery.isError.value" type="error">
      {{ messageFor(roomQuery.error.value) }}
    </NText>
    <MessageStream v-else-if="isStream" :room-id="roomId" :read-only="isArchived" />
    <ThreadList v-else-if="isThreadRoom" :room-id="roomId" :read-only="isArchived" />
  </NFlex>
</template>
