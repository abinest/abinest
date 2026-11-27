<script setup lang="ts">
import { type Person } from "@abinest/contracts";
import { PlusIcon, UsersIcon } from "@lucide/vue";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { NButton, NFlex, NIcon, NPopover, NText, useMessage } from "naive-ui";
import { ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import { queryKeys } from "@/api/query-keys";
import { roomsApi } from "@/api/rooms.api";
import NewGroupDialog from "@/components/layout/NewGroupDialog.vue";
import PeoplePicker from "@/components/people/PeoplePicker.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";

const emit = defineEmits<{ navigate: [] }>();

const { t } = useI18n();
const router = useRouter();
const message = useMessage();
const queryClient = useQueryClient();
const { messageFor } = useErrorMessage();

const open = ref(false);
const groupDialogOpen = ref(false);
const openError = ref<string | null>(null);

watch(open, () => {
  openError.value = null;
});

const openMutation = useMutation({
  mutationFn: (userId: string) => roomsApi.openPrivate(userId),
  onSuccess: async (room) => {
    open.value = false;
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
    await queryClient.invalidateQueries({ queryKey: queryKeys.rooms.detail(room.id) });
    message.success(t("directory.privateOpened"));
    emit("navigate");
    await router.push({ name: "rooms", params: { roomId: room.id } });
  },
  onError: (error: unknown) => {
    openError.value = messageFor(error);
  },
});

function onSelect(person: Person): void {
  if (openMutation.isPending.value) {
    return;
  }
  openError.value = null;
  openMutation.mutate(person.id);
}

function startGroup(): void {
  open.value = false;
  groupDialogOpen.value = true;
}
</script>

<template>
  <NPopover v-model:show="open" trigger="click" placement="bottom-start" :width="320">
    <template #trigger>
      <NButton
        quaternary
        circle
        size="tiny"
        :title="t('directory.addDirect')"
        :aria-label="t('directory.addDirect')"
      >
        <template #icon>
          <NIcon :size="14" :component="PlusIcon" />
        </template>
      </NButton>
    </template>
    <NFlex vertical :size="8" class="direct-add">
      <NButton
        class="direct-add-group"
        secondary
        block
        size="small"
        :disabled="openMutation.isPending.value"
        @click="startGroup"
      >
        <template #icon>
          <NIcon :component="UsersIcon" />
        </template>
        {{ t("groups.newGroup") }}
      </NButton>
      <PeoplePicker
        :busy-id="openMutation.isPending.value ? (openMutation.variables.value ?? null) : null"
        :disabled="openMutation.isPending.value"
        @select="onSelect"
      />
      <NText v-if="openError" type="error">{{ openError }}</NText>
    </NFlex>
  </NPopover>
  <NewGroupDialog v-model:show="groupDialogOpen" @navigate="emit('navigate')" />
</template>

<style scoped>
.direct-add {
  padding: 4px;
}
</style>
