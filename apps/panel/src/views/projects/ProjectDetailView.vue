<script setup lang="ts">
import { type UpdateProjectInput, updateProjectSchema } from "@abinest/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import {
  type FormInst,
  NButton,
  NFlex,
  NForm,
  NFormItem,
  NInput,
  NPopconfirm,
  NText,
  useMessage,
} from "naive-ui";
import { computed, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { z } from "zod";

import { projectsApi } from "@/api/projects.api";
import { queryKeys } from "@/api/query-keys";
import PageTitle from "@/components/page-title/PageTitle.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useZodFieldRule } from "@/composables/useZodForm";

const nameFieldSchema = z.string().trim().min(1).max(120);
const descriptionFieldSchema = z.string().trim().max(500);

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const queryClient = useQueryClient();
const message = useMessage();
const { messageFor } = useErrorMessage();

const slug = computed(() => String(route.params.slug));
const formRef = ref<FormInst | null>(null);
const updateError = ref<string | null>(null);
const deleteError = ref<string | null>(null);
const model = reactive({ name: "", description: "" });

const rules = {
  name: useZodFieldRule(nameFieldSchema, "name"),
  description: useZodFieldRule(descriptionFieldSchema, "description"),
};

const projectQuery = useQuery({
  queryKey: computed(() => queryKeys.projects.detail(slug.value)),
  queryFn: () => projectsApi.get(slug.value),
});

const project = computed(() => projectQuery.data.value);
const isAdmin = computed(() => project.value?.membershipRole === "ADMIN");

watch(
  () => project.value,
  (value) => {
    if (!value) {
      return;
    }
    model.name = value.name;
    model.description = value.description ?? "";
  },
  { immediate: true },
);

const updateProject = useMutation({
  mutationFn: (input: UpdateProjectInput) => projectsApi.update(slug.value, input),
  onSuccess: async (updated) => {
    updateError.value = null;
    message.success(t("projects.saved"));
    queryClient.setQueryData(queryKeys.projects.detail(updated.slug), updated);
    await queryClient.invalidateQueries({ queryKey: queryKeys.projects.list });
    if (updated.slug !== slug.value) {
      await router.replace({ name: "project-detail", params: { slug: updated.slug } });
    }
  },
  onError: (error: unknown) => {
    updateError.value = messageFor(error);
  },
});

const deleteProject = useMutation({
  mutationFn: () => projectsApi.remove(slug.value),
  onSuccess: async () => {
    deleteError.value = null;
    message.success(t("projects.deleted"));
    await queryClient.invalidateQueries({ queryKey: queryKeys.projects.all });
    await router.push({ name: "projects" });
  },
  onError: (error: unknown) => {
    deleteError.value = messageFor(error);
  },
});

function roleLabel(role: "ADMIN" | "MEMBER"): string {
  return role === "ADMIN" ? t("projects.roleAdmin") : t("projects.roleMember");
}

async function onSubmit(): Promise<void> {
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }

  const parsed = updateProjectSchema.safeParse({
    name: model.name,
    description: model.description,
  });
  if (!parsed.success) {
    return;
  }

  updateError.value = null;
  updateProject.mutate(parsed.data);
}

function onDelete(): void {
  deleteError.value = null;
  deleteProject.mutate();
}
</script>

<template>
  <NFlex vertical>
    <PageTitle :title="t('projects.detailTitle')">
      <template #leading>
        <NFlex :size="12">
          <RouterLink :to="{ name: 'projects' }">{{ t("projects.back") }}</RouterLink>
          <RouterLink :to="{ name: 'time', query: { project: slug } }">
            {{ t("time.open") }}
          </RouterLink>
        </NFlex>
      </template>
    </PageTitle>

    <NText v-if="projectQuery.isPending.value" depth="3">{{ t("common.loading") }}</NText>
    <NText v-else-if="projectQuery.isError.value" type="error">
      {{ messageFor(projectQuery.error.value) }}
    </NText>

    <template v-else-if="project">
      <NText depth="3">{{ t("projects.role") }}: {{ roleLabel(project.membershipRole) }}</NText>

      <NForm
        ref="formRef"
        :model="model"
        :rules="isAdmin ? rules : undefined"
        @submit.prevent="onSubmit"
      >
        <NFormItem path="name" :label="t('projects.name')">
          <NInput
            v-model:value="model.name"
            placeholder=""
            :disabled="!isAdmin"
            :input-props="{ autocomplete: 'off' }"
          />
        </NFormItem>
        <NFormItem path="description" :label="t('projects.description')">
          <NInput
            v-model:value="model.description"
            type="textarea"
            placeholder=""
            :disabled="!isAdmin"
            :input-props="{ autocomplete: 'off' }"
          />
        </NFormItem>
        <NFormItem :label="t('projects.slug')">
          <NInput :value="project.slug" placeholder="" disabled />
        </NFormItem>

        <NFlex v-if="isAdmin">
          <NFlex vertical>
            <NText v-if="updateError" type="error">{{ updateError }}</NText>
            <NButton attr-type="submit" type="primary" :loading="updateProject.isPending.value">
              {{ t("common.save") }}
            </NButton>
          </NFlex>
          <NFlex vertical>
            <NText v-if="deleteError" type="error">{{ deleteError }}</NText>
            <NPopconfirm @positive-click="onDelete">
              <template #trigger>
                <NButton type="error" :loading="deleteProject.isPending.value">
                  {{ t("projects.delete") }}
                </NButton>
              </template>
              {{ t("projects.deleteConfirm") }}
            </NPopconfirm>
          </NFlex>
        </NFlex>
      </NForm>
    </template>
  </NFlex>
</template>
