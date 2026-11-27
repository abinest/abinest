<script setup lang="ts">
import { type CreateGroupRoomBody, derivedGroupName, type Person } from "@abinest/contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { NButton, NFlex, NForm, NFormItem, NInput, NModal, NText, useMessage } from "naive-ui";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import { queryKeys } from "@/api/query-keys";
import { roomsApi } from "@/api/rooms.api";
import PeoplePicker from "@/components/people/PeoplePicker.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useAuthStore } from "@/stores/auth.store";

const emit = defineEmits<{ navigate: [] }>();

const MINIMUM_PEOPLE = 2;

const show = defineModel<boolean>("show", { required: true });

const { t } = useI18n();
const router = useRouter();
const message = useMessage();
const queryClient = useQueryClient();
const auth = useAuthStore();
const { messageFor } = useErrorMessage();

const name = ref("");
const selected = ref<Person[]>([]);
const writeError = ref<string | null>(null);

const placeholder = computed(() =>
  selected.value.length > 0
    ? derivedGroupName(selected.value, auth.user?.id ?? "")
    : t("groups.namePlaceholder"),
);

watch(
  show,
  (open) => {
    if (open) {
      name.value = "";
      selected.value = [];
      writeError.value = null;
    }
  },
  { immediate: true },
);

const create = useMutation({
  mutationFn: (body: CreateGroupRoomBody) => roomsApi.createGroup(body),
  onSuccess: async (room) => {
    show.value = false;
    queryClient.setQueryData(queryKeys.rooms.detail(room.id), room);
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
    message.success(t("groups.created"));
    emit("navigate");
    await router.push({ name: "rooms", params: { roomId: room.id } });
  },
  onError: (error: unknown) => {
    writeError.value = messageFor(error);
  },
});

const canCreate = computed(
  () => selected.value.length >= MINIMUM_PEOPLE && !create.isPending.value,
);

function addPerson(person: Person): void {
  selected.value = [...selected.value, person];
}

function removePerson(id: string): void {
  selected.value = selected.value.filter((person) => person.id !== id);
}

function onSubmit(): void {
  if (!canCreate.value) {
    return;
  }
  writeError.value = null;
  const trimmed = name.value.trim();
  create.mutate({
    userIds: selected.value.map((person) => person.id),
    ...(trimmed.length > 0 ? { name: trimmed } : {}),
  });
}

function onUpdateShow(value: boolean): void {
  if (!create.isPending.value) {
    show.value = value;
  }
}
</script>

<template>
  <NModal
    :show="show"
    preset="card"
    class="new-group-modal"
    :title="t('groups.newGroup')"
    :mask-closable="!create.isPending.value"
    @update:show="onUpdateShow"
  >
    <NForm @submit.prevent="onSubmit">
      <NFormItem :label="t('groups.nameLabel')">
        <NInput
          v-model:value="name"
          :maxlength="120"
          :placeholder="placeholder"
          :disabled="create.isPending.value"
        />
      </NFormItem>
      <NFormItem :label="t('groups.peopleLabel')" :show-feedback="false">
        <PeoplePicker
          class="new-group-people"
          :selected="selected"
          :exclude-ids="auth.user ? [auth.user.id] : []"
          :disabled="create.isPending.value"
          @select="addPerson"
          @remove="removePerson"
        />
      </NFormItem>
    </NForm>
    <template #footer>
      <NFlex vertical :size="8">
        <NText v-if="writeError" type="error">{{ writeError }}</NText>
        <NFlex justify="space-between" align="center" :size="8">
          <NText depth="3" class="new-group-hint">
            {{ selected.length < MINIMUM_PEOPLE ? t("groups.minimum") : "" }}
          </NText>
          <NFlex :size="8">
            <NButton :disabled="create.isPending.value" @click="onUpdateShow(false)">
              {{ t("common.cancel") }}
            </NButton>
            <NButton
              class="new-group-submit"
              type="primary"
              :loading="create.isPending.value"
              :disabled="!canCreate"
              @click="onSubmit"
            >
              {{ t("groups.create") }}
            </NButton>
          </NFlex>
        </NFlex>
      </NFlex>
    </template>
  </NModal>
</template>

<style scoped>
:global(.new-group-modal) {
  width: min(440px, calc(100vw - 32px));
}

.new-group-people {
  width: 100%;
}

.new-group-hint {
  font-size: 12px;
}
</style>
