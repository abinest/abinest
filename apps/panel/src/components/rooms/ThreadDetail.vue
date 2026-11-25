<script setup lang="ts">
import { type Message } from "@abinest/contracts";
import { useQuery } from "@tanstack/vue-query";
import { NFlex, NText } from "naive-ui";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { RouterLink } from "vue-router";

import { messagesApi } from "@/api/messages.api";
import { queryKeys } from "@/api/query-keys";
import RoomPendingState from "@/components/rooms/RoomPendingState.vue";
import ThreadCard from "@/components/rooms/ThreadCard.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useActiveRoomMarkRead } from "@/composables/useRealtimeRooms";

const props = withDefaults(
  defineProps<{
    roomId: string;
    focusMessage: Message;
    readOnly?: boolean;
  }>(),
  { readOnly: false },
);

const { t } = useI18n();
const { messageFor } = useErrorMessage();

const parentId = computed(() => props.focusMessage.parentId);
const needsParent = computed(() => parentId.value != null && parentId.value.length > 0);

const parentQuery = useQuery({
  queryKey: computed(() => queryKeys.messages.detail(parentId.value ?? "")),
  queryFn: () => messagesApi.get(parentId.value ?? ""),
  enabled: needsParent,
});

const root = computed(() => {
  if (!needsParent.value) {
    return props.focusMessage;
  }
  return parentQuery.data.value ?? null;
});

const parentError = computed(() => {
  if (!needsParent.value || !parentQuery.isError.value) {
    return null;
  }
  return messageFor(parentQuery.error.value);
});

const parentPending = computed(() => needsParent.value && parentQuery.isPending.value);

const focusRoot = computed(() => !needsParent.value);
const focusReplyId = computed(() => (needsParent.value ? props.focusMessage.id : null));

const threadSequence = ref(0);
useActiveRoomMarkRead(
  () => props.roomId,
  () => threadSequence.value,
);

function onRenderedSequence(sequence: number): void {
  if (sequence <= threadSequence.value) {
    return;
  }
  threadSequence.value = sequence;
}
</script>

<template>
  <NFlex class="thread-detail" vertical :size="16">
    <RouterLink class="thread-detail-back" :to="{ name: 'rooms', params: { roomId } }">
      {{ t("rooms.back") }}
    </RouterLink>
    <RoomPendingState v-if="parentPending" variant="replies" />
    <NText v-else-if="parentError" type="error">{{ parentError }}</NText>
    <ThreadCard
      v-else-if="root"
      :room-id="roomId"
      :thread="root"
      :read-only="readOnly"
      isolated
      :focus-root="focusRoot"
      :focus-reply-id="focusReplyId"
      @rendered-sequence="onRenderedSequence"
    />
  </NFlex>
</template>

<style scoped>
.thread-detail {
  min-width: 0;
}

.thread-detail-back {
  align-self: flex-start;
  color: var(--primary-color);
  text-decoration: none;
}

.thread-detail-back:hover {
  text-decoration: underline;
}
</style>
