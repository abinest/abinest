<script setup lang="ts">
import {
  type CreateProjectInput,
  type CreateWorkspaceInput,
  type CreateWorkspaceRoomInput,
  createProjectSchema,
  createWorkspaceRoomSchema,
  createWorkspaceSchema,
} from "@abinest/contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import {
  type FormInst,
  NButton,
  NCard,
  NFlex,
  NForm,
  NFormItem,
  NInput,
  NSelect,
  NText,
  useMessage,
} from "naive-ui";
import { computed, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { z } from "zod";

import { projectsApi } from "@/api/projects.api";
import { queryKeys } from "@/api/query-keys";
import { workspacesApi } from "@/api/workspaces.api";
import PageTitle from "@/components/page-title/PageTitle.vue";
import { useCanCreateProjects } from "@/composables/useCanCreateProjects";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useZodFieldRule } from "@/composables/useZodForm";
import { type SetupStep } from "@/lib/panel-landing";

const props = defineProps<{ step: SetupStep }>();

const descriptionFieldSchema = z.string().trim().max(500);

const { t } = useI18n();
const router = useRouter();
const queryClient = useQueryClient();
const message = useMessage();
const { messageFor } = useErrorMessage();
const canCreateProjects = useCanCreateProjects();

const notice = computed(() => {
  if (props.step.kind === "member") {
    return t("dashboard.setup.member");
  }
  if (props.step.kind === "project" && !canCreateProjects.value) {
    return t("dashboard.setup.invitation");
  }
  return null;
});

const formRef = ref<FormInst | null>(null);
const writeError = ref<string | null>(null);
const model = reactive({ name: "", description: "" });
const kind = ref<"ANNOUNCEMENT" | "CHAT">("CHAT");

const rules = {
  name: useZodFieldRule(createProjectSchema.shape.name, "name"),
  description: useZodFieldRule(descriptionFieldSchema, "description"),
};

const lead = computed(() => {
  if (props.step.kind === "workspace") {
    return t("dashboard.setup.workspaceLead");
  }
  if (props.step.kind === "room") {
    return t("dashboard.setup.roomLead");
  }
  if (props.step.kind === "project" && canCreateProjects.value) {
    return t("dashboard.setup.projectLead");
  }
  return undefined;
});

const submitLabel = computed(() => {
  if (props.step.kind === "workspace") {
    return t("directory.addWorkspace");
  }
  if (props.step.kind === "room") {
    return t("directory.addRoom");
  }
  return t("projects.create");
});

const kindOptions = computed(() => [
  { label: t("rooms.chat"), value: "CHAT" as const },
  { label: t("rooms.thread"), value: "ANNOUNCEMENT" as const },
]);

const create = useMutation({
  mutationFn: async (): Promise<{ roomId: string | null }> => {
    const step = props.step;
    if (step.kind === "project") {
      const parsed = createProjectSchema.safeParse({
        name: model.name,
        description: model.description,
      });
      if (!parsed.success) {
        throw new Error("validation");
      }
      const input: CreateProjectInput = parsed.data;
      await projectsApi.create(input);
      return { roomId: null };
    }

    if (step.kind === "workspace") {
      const parsed = createWorkspaceSchema.safeParse({ name: model.name });
      if (!parsed.success) {
        throw new Error("validation");
      }
      const input: CreateWorkspaceInput = parsed.data;
      await workspacesApi.create(step.projectSlug, input);
      return { roomId: null };
    }

    if (step.kind !== "room") {
      return { roomId: null };
    }

    const parsed = createWorkspaceRoomSchema.safeParse({
      name: model.name,
      kind: kind.value,
    });
    if (!parsed.success) {
      throw new Error("validation");
    }
    const input: CreateWorkspaceRoomInput = parsed.data;
    const room = await workspacesApi.createRoom(step.projectSlug, step.workspaceSlug, input);
    return { roomId: room.id };
  },
  onSuccess: async (result) => {
    writeError.value = null;
    model.name = "";
    model.description = "";
    kind.value = "CHAT";
    const step = props.step;
    if (result.roomId) {
      message.success(t("directory.roomCreated"));
      await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
      await router.replace({ name: "rooms", params: { roomId: result.roomId } });
      return;
    }
    if (step.kind === "project") {
      message.success(t("projects.created"));
      await queryClient.invalidateQueries({ queryKey: queryKeys.projects.all });
    } else {
      message.success(t("directory.workspaceCreated"));
    }
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
  },
  onError: (error: unknown) => {
    if (error instanceof Error && error.message === "validation") {
      return;
    }
    writeError.value = messageFor(error);
  },
});

watch(
  () => props.step.kind,
  () => {
    writeError.value = null;
    model.name = "";
    model.description = "";
    kind.value = "CHAT";
  },
);

async function onSubmit(): Promise<void> {
  if (props.step.kind === "member") {
    return;
  }
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }
  writeError.value = null;
  create.mutate();
}
</script>

<template>
  <NFlex vertical :size="16">
    <PageTitle :title="t('dashboard.setup.title')" :description="lead" />
    <NCard>
      <NText v-if="notice">{{ notice }}</NText>
      <NForm v-else ref="formRef" :model="model" :rules="rules" @submit.prevent="onSubmit">
        <NFormItem path="name" :label="t('projects.name')">
          <NInput
            v-model:value="model.name"
            placeholder=""
            :input-props="{ autocomplete: 'off' }"
          />
        </NFormItem>
        <NFormItem
          v-if="step.kind === 'project'"
          path="description"
          :label="t('projects.description')"
        >
          <NInput
            v-model:value="model.description"
            type="textarea"
            placeholder=""
            :input-props="{ autocomplete: 'off' }"
          />
        </NFormItem>
        <NFormItem v-if="step.kind === 'room'" :label="t('rooms.kind')">
          <NSelect v-model:value="kind" :options="kindOptions" />
        </NFormItem>
        <NText v-if="writeError" type="error">{{ writeError }}</NText>
        <NButton attr-type="submit" type="primary" :loading="create.isPending.value">
          {{ submitLabel }}
        </NButton>
      </NForm>
    </NCard>
  </NFlex>
</template>
