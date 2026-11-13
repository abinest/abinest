<script setup lang="ts">
import { updateWorkspaceSchema } from "@abinest/contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import {
  type FormInst,
  NButton,
  NForm,
  NFormItem,
  NInput,
  NModal,
  NText,
  useMessage,
} from "naive-ui";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import { queryKeys } from "@/api/query-keys";
import { workspacesApi } from "@/api/workspaces.api";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useZodFieldRule } from "@/composables/useZodForm";

const props = defineProps<{
  show: boolean;
  mode: "workspace" | "room";
  projectSlug: string;
  workspaceSlug: string;
  roomSlug?: string;
  initialName: string;
}>();

const emit = defineEmits<{
  "update:show": [value: boolean];
}>();

const { t } = useI18n();
const message = useMessage();
const queryClient = useQueryClient();
const { messageFor } = useErrorMessage();

const name = ref(props.initialName);
const writeError = ref<string | null>(null);
const formRef = ref<FormInst | null>(null);

const rules = {
  name: useZodFieldRule(updateWorkspaceSchema.shape.name, "name"),
};

const title = computed(() =>
  props.mode === "workspace" ? t("directory.renameWorkspace") : t("directory.renameRoom"),
);

watch(
  () => props.show,
  (open) => {
    if (open) {
      name.value = props.initialName;
      writeError.value = null;
    }
  },
);

const save = useMutation({
  mutationFn: async () => {
    if (props.mode === "workspace") {
      await workspacesApi.update(props.projectSlug, props.workspaceSlug, { name: name.value });
      return;
    }
    const roomSlug = props.roomSlug;
    if (!roomSlug) {
      return;
    }
    await workspacesApi.updateRoom(props.projectSlug, props.workspaceSlug, roomSlug, {
      name: name.value,
    });
  },
  onSuccess: async () => {
    writeError.value = null;
    emit("update:show", false);
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
    message.success(
      props.mode === "workspace" ? t("directory.workspaceRenamed") : t("directory.roomRenamed"),
    );
  },
  onError: (error: unknown) => {
    writeError.value = messageFor(error);
  },
});

async function onSubmit(event: Event): Promise<void> {
  event.preventDefault();
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }
  const parsed = updateWorkspaceSchema.safeParse({ name: name.value });
  if (!parsed.success) {
    return;
  }
  save.mutate();
}

function close(): void {
  if (save.isPending.value) {
    return;
  }
  emit("update:show", false);
}
</script>

<template>
  <NModal
    :show="show"
    preset="card"
    :title="title"
    style="width: 400px"
    :mask-closable="!save.isPending.value"
    @update:show="(value) => !save.isPending.value && emit('update:show', value)"
  >
    <NForm ref="formRef" :model="{ name }" :rules="rules" @submit="onSubmit">
      <NFormItem path="name" :label="t('directory.name')">
        <NInput v-model:value="name" :disabled="save.isPending.value" />
      </NFormItem>
      <NText v-if="writeError" type="error">{{ writeError }}</NText>
      <NButton
        type="primary"
        attr-type="submit"
        block
        :loading="save.isPending.value"
        :disabled="save.isPending.value"
      >
        {{ t("directory.save") }}
      </NButton>
      <NButton
        class="directory-rename-cancel"
        quaternary
        block
        :disabled="save.isPending.value"
        @click="close"
      >
        {{ t("common.cancel") }}
      </NButton>
    </NForm>
  </NModal>
</template>

<style scoped>
.directory-rename-cancel {
  margin-top: 8px;
}
</style>
