<script setup lang="ts">
import { type Person, type Room } from "@abinest/contracts";
import { UserPlusIcon } from "@lucide/vue";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { NButton, NFlex, NIcon, NText, useMessage } from "naive-ui";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import { queryKeys } from "@/api/query-keys";
import { roomsApi } from "@/api/rooms.api";
import PeoplePicker from "@/components/people/PeoplePicker.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";

const props = defineProps<{
  room: Room;
}>();

const { t } = useI18n();
const message = useMessage();
const queryClient = useQueryClient();
const { messageFor } = useErrorMessage();

const open = ref(false);
const writeError = ref<string | null>(null);

watch(
  () => props.room.id,
  () => {
    open.value = false;
    writeError.value = null;
  },
);

const participantIds = computed(() => props.room.participants.map((row) => row.userId));

const add = useMutation({
  mutationFn: (input: { roomId: string; userId: string }) =>
    roomsApi.addParticipant(input.roomId, input.userId),
  onSuccess: async (room) => {
    writeError.value = null;
    queryClient.setQueryData(queryKeys.rooms.detail(room.id), room);
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
    message.success(t("rooms.participantAdded"));
  },
  onError: (error: unknown) => {
    writeError.value = messageFor(error);
  },
});

function onSelect(person: Person): void {
  if (add.isPending.value) {
    return;
  }
  writeError.value = null;
  add.mutate({ roomId: props.room.id, userId: person.id });
}
</script>

<template>
  <NFlex vertical :size="8">
    <NButton
      class="group-add-toggle"
      secondary
      block
      size="small"
      :aria-expanded="open"
      @click="open = !open"
    >
      <template #icon>
        <NIcon :component="UserPlusIcon" />
      </template>
      {{ t("rooms.addPeople") }}
    </NButton>
    <PeoplePicker
      v-if="open"
      :exclude-ids="participantIds"
      :busy-id="add.isPending.value ? (add.variables.value?.userId ?? null) : null"
      :disabled="add.isPending.value"
      @select="onSelect"
    />
    <NText v-if="writeError" type="error">{{ writeError }}</NText>
  </NFlex>
</template>
