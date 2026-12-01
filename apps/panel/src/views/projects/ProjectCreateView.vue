<script setup lang="ts">
import { type CreateProjectInput, createProjectSchema } from "@abinest/contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import {
  type FormInst,
  NButton,
  NFlex,
  NForm,
  NFormItem,
  NInput,
  NText,
  useMessage,
} from "naive-ui";
import { reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { z } from "zod";

import { projectsApi } from "@/api/projects.api";
import { queryKeys } from "@/api/query-keys";
import PageTitle from "@/components/page-title/PageTitle.vue";
import { useCanCreateProjects } from "@/composables/useCanCreateProjects";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useZodFieldRule } from "@/composables/useZodForm";

const nameFieldSchema = z.string().trim().min(1).max(120);
const descriptionFieldSchema = z.string().trim().max(500);

const { t } = useI18n();
const router = useRouter();
const queryClient = useQueryClient();
const message = useMessage();
const { messageFor } = useErrorMessage();
const canCreate = useCanCreateProjects();

// Watched rather than guarded in the router, which would have to wait for the settings read.
watch(
  canCreate,
  (allowed) => {
    if (!allowed) {
      void router.replace({ name: "projects" });
    }
  },
  { immediate: true },
);

const formRef = ref<FormInst | null>(null);
const writeError = ref<string | null>(null);
const model = reactive({ name: "", description: "" });

const rules = {
  name: useZodFieldRule(nameFieldSchema, "name"),
  description: useZodFieldRule(descriptionFieldSchema, "description"),
};

const createProject = useMutation({
  mutationFn: (input: CreateProjectInput) => projectsApi.create(input),
  onSuccess: async (project) => {
    writeError.value = null;
    message.success(t("projects.created"));
    await queryClient.invalidateQueries({ queryKey: queryKeys.projects.all });
    await router.push({ name: "project-detail", params: { slug: project.slug } });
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

  const parsed = createProjectSchema.safeParse({
    name: model.name,
    description: model.description,
  });
  if (!parsed.success) {
    return;
  }

  writeError.value = null;
  createProject.mutate(parsed.data);
}
</script>

<template>
  <NFlex v-if="canCreate" vertical>
    <PageTitle :title="t('projects.createTitle')">
      <template #leading>
        <RouterLink :to="{ name: 'projects' }">{{ t("projects.back") }}</RouterLink>
      </template>
    </PageTitle>

    <NForm ref="formRef" :model="model" :rules="rules" @submit.prevent="onSubmit">
      <NFormItem path="name" :label="t('projects.name')">
        <NInput v-model:value="model.name" placeholder="" :input-props="{ autocomplete: 'off' }" />
      </NFormItem>
      <NFormItem path="description" :label="t('projects.description')">
        <NInput
          v-model:value="model.description"
          type="textarea"
          placeholder=""
          :input-props="{ autocomplete: 'off' }"
        />
      </NFormItem>
      <NText v-if="writeError" type="error">{{ writeError }}</NText>
      <NButton attr-type="submit" type="primary" :loading="createProject.isPending.value">
        {{ t("projects.create") }}
      </NButton>
    </NForm>
  </NFlex>
</template>
