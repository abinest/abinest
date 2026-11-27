<script setup lang="ts">
import { derivedGroupName, type Room } from "@abinest/contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { NButton, NForm, NFormItem, NInput, NInputGroup, NText, useMessage } from "naive-ui";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import { queryKeys } from "@/api/query-keys";
import { roomsApi } from "@/api/rooms.api";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useAuthStore } from "@/stores/auth.store";

const props = defineProps<{
  room: Room;
}>();

const { t } = useI18n();
const message = useMessage();
const queryClient = useQueryClient();
const auth = useAuthStore();
const { messageFor } = useErrorMessage();

const draft = ref("");
const writeError = ref<string | null>(null);

watch(
  () => [props.room.id, props.room.customName] as const,
  () => {
    draft.value = props.room.customName ?? "";
    writeError.value = null;
  },
  { immediate: true },
);

const placeholder = computed(() =>
  derivedGroupName(
    props.room.participants.map((row) => ({ id: row.userId, email: row.email, name: row.name })),
    auth.user?.id ?? "",
  ),
);

const dirty = computed(() => draft.value.trim() !== (props.room.customName ?? ""));

const rename = useMutation({
  mutationFn: (input: { roomId: string; name: string | null }) =>
    roomsApi.renameGroup(input.roomId, { name: input.name }),
  onSuccess: async (room) => {
    writeError.value = null;
    queryClient.setQueryData(queryKeys.rooms.detail(room.id), room);
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
    message.success(t("rooms.groupNameSaved"));
  },
  onError: (error: unknown) => {
    writeError.value = messageFor(error);
  },
});

function onSubmit(): void {
  if (!dirty.value || rename.isPending.value) {
    return;
  }
  writeError.value = null;
  const trimmed = draft.value.trim();
  rename.mutate({ roomId: props.room.id, name: trimmed.length > 0 ? trimmed : null });
}
</script>

<template>
  <NForm class="group-name-form" @submit.prevent="onSubmit">
    <NFormItem :label="t('rooms.groupName')" :show-feedback="false">
      <NInputGroup>
        <NInput
          :value="draft"
          clearable
          :maxlength="120"
          :placeholder="placeholder"
          :disabled="rename.isPending.value"
          @update:value="draft = $event"
        />
        <NButton
          class="group-name-save"
          attr-type="submit"
          :loading="rename.isPending.value"
          :disabled="!dirty || rename.isPending.value"
        >
          {{ t("rooms.saveGroupName") }}
        </NButton>
      </NInputGroup>
    </NFormItem>
    <NText v-if="writeError" type="error">{{ writeError }}</NText>
  </NForm>
</template>
