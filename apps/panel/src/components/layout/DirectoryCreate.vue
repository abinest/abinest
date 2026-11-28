<script setup lang="ts">
import { createWorkspaceSchema, workspaceRoomKindSchema } from "@abinest/contracts";
import { PlusIcon } from "@lucide/vue";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import {
  type FormInst,
  NButton,
  NForm,
  NFormItem,
  NInput,
  NPopover,
  NSelect,
  NText,
  useMessage,
} from "naive-ui";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import { queryKeys } from "@/api/query-keys";
import { workspacesApi } from "@/api/workspaces.api";
import DirectoryAction from "@/components/layout/directory/DirectoryAction.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useZodFieldRule } from "@/composables/useZodForm";

const props = defineProps<{
  projectSlug: string;
  workspaceSlug: string;
}>();

const { t } = useI18n();
const message = useMessage();
const queryClient = useQueryClient();
const { messageFor } = useErrorMessage();

const open = ref(false);
const name = ref("");
const kind = ref<"ANNOUNCEMENT" | "CHAT">("CHAT");
const writeError = ref<string | null>(null);
const formRef = ref<FormInst | null>(null);

const rules = {
  name: useZodFieldRule(createWorkspaceSchema.shape.name, "name"),
};

const kindOptions = computed(() => [
  { label: t("rooms.thread"), value: "ANNOUNCEMENT" as const },
  { label: t("rooms.chat"), value: "CHAT" as const },
]);

const create = useMutation({
  mutationFn: () =>
    workspacesApi.createRoom(props.projectSlug, props.workspaceSlug, {
      name: name.value,
      kind: kind.value,
    }),
  onSuccess: async () => {
    writeError.value = null;
    name.value = "";
    kind.value = "CHAT";
    open.value = false;
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
    message.success(t("directory.roomCreated"));
  },
  onError: (error: unknown) => {
    writeError.value = messageFor(error);
  },
});

async function onSubmit(): Promise<void> {
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }

  const parsedName = createWorkspaceSchema.safeParse({ name: name.value });
  if (!parsedName.success) {
    return;
  }
  if (!workspaceRoomKindSchema.safeParse(kind.value).success) {
    return;
  }

  writeError.value = null;
  create.mutate();
}
</script>

<template>
  <NPopover v-model:show="open" trigger="click" placement="right">
    <template #trigger>
      <DirectoryAction
        :class="{ 'directory-action--open': open }"
        :icon="PlusIcon"
        :label="t('directory.addRoom')"
      />
    </template>
    <NForm
      ref="formRef"
      class="directory-create-form"
      :model="{ name }"
      :rules="rules"
      @submit.prevent="onSubmit"
    >
      <NText v-if="writeError" type="error" tag="p">{{ writeError }}</NText>
      <NFormItem path="name" :label="t('projects.name')">
        <NInput v-model:value="name" />
      </NFormItem>
      <NFormItem :label="t('rooms.kind')" :show-feedback="false">
        <NSelect v-model:value="kind" :options="kindOptions" />
      </NFormItem>
      <NButton
        type="primary"
        attr-type="submit"
        block
        :loading="create.isPending.value"
        :disabled="create.isPending.value"
      >
        {{ t("directory.addRoom") }}
      </NButton>
    </NForm>
  </NPopover>
</template>

<style scoped>
.directory-create-form {
  width: 240px;
}
</style>
