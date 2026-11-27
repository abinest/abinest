<script setup lang="ts">
import { createWorkspaceSchema } from "@abinest/contracts";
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
import { ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import { queryKeys } from "@/api/query-keys";
import { workspacesApi } from "@/api/workspaces.api";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useZodFieldRule } from "@/composables/useZodForm";

const props = defineProps<{
  show: boolean;
  projectSlug: string;
}>();

const emit = defineEmits<{
  "update:show": [value: boolean];
}>();

const { t } = useI18n();
const message = useMessage();
const queryClient = useQueryClient();
const { messageFor } = useErrorMessage();

const name = ref("");
const writeError = ref<string | null>(null);
const formRef = ref<FormInst | null>(null);

const rules = {
  name: useZodFieldRule(createWorkspaceSchema.shape.name, "name"),
};

watch(
  () => props.show,
  (open) => {
    if (open) {
      name.value = "";
      writeError.value = null;
    }
  },
  { immediate: true },
);

const create = useMutation({
  mutationFn: () => workspacesApi.create(props.projectSlug, { name: name.value }),
  onSuccess: async () => {
    writeError.value = null;
    emit("update:show", false);
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
    message.success(t("directory.workspaceCreated"));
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
  if (!createWorkspaceSchema.safeParse({ name: name.value }).success) {
    return;
  }
  writeError.value = null;
  create.mutate();
}

function onUpdateShow(value: boolean): void {
  if (create.isPending.value) {
    return;
  }
  emit("update:show", value);
}
</script>

<template>
  <NModal
    :show="show"
    preset="card"
    class="directory-create-modal"
    :title="t('directory.addWorkspace')"
    :mask-closable="!create.isPending.value"
    @update:show="onUpdateShow"
  >
    <NForm ref="formRef" :model="{ name }" :rules="rules" @submit.prevent="onSubmit">
      <NFormItem path="name" :label="t('directory.name')">
        <NInput v-model:value="name" :disabled="create.isPending.value" />
      </NFormItem>
      <NText v-if="writeError" class="directory-create-error" type="error">{{ writeError }}</NText>
      <NButton
        class="directory-create-submit"
        type="primary"
        attr-type="submit"
        block
        :loading="create.isPending.value"
        :disabled="create.isPending.value"
      >
        {{ t("directory.addWorkspace") }}
      </NButton>
    </NForm>
  </NModal>
</template>

<style scoped>
:global(.directory-create-modal) {
  width: min(400px, calc(100vw - 32px));
}
</style>
