<script setup lang="ts">
import { type JoinToken, type JoinTokenDuration } from "@abinest/contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import {
  NButton,
  NFlex,
  NForm,
  NFormItem,
  NInput,
  NInputGroup,
  NModal,
  NSelect,
  NText,
  useMessage,
} from "naive-ui";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import { projectsApi } from "@/api/projects.api";
import { queryKeys } from "@/api/query-keys";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { joinUrl } from "@/lib/join-url";

const props = defineProps<{
  show: boolean;
  projectSlug: string;
}>();

const emit = defineEmits<{
  "update:show": [value: boolean];
}>();

const durations = [
  "unlimited",
  "30d",
  "7d",
  "1d",
  "1h",
] as const satisfies readonly JoinTokenDuration[];

const { t } = useI18n();
const router = useRouter();
const message = useMessage();
const queryClient = useQueryClient();
const { messageFor } = useErrorMessage();

const duration = ref<JoinTokenDuration>("7d");
const createdLink = ref<JoinToken | null>(null);
const createError = ref<string | null>(null);
const copyError = ref<string | null>(null);

const durationLabels = computed<Record<JoinTokenDuration, string>>(() => ({
  unlimited: t("projects.durationUnlimited"),
  "30d": t("projects.duration30d"),
  "7d": t("projects.duration7d"),
  "1d": t("projects.duration1d"),
  "1h": t("projects.duration1h"),
}));

const durationOptions = computed(() =>
  durations.map((value) => ({ value, label: durationLabels.value[value] })),
);

const createdUrl = computed(() =>
  createdLink.value ? joinUrl(router, createdLink.value.token) : "",
);

const createMutation = useMutation({
  mutationFn: () => projectsApi.createJoinToken(props.projectSlug, { duration: duration.value }),
  onSuccess: async (token) => {
    createdLink.value = token;
    message.success(t("projects.joinTokenCreated"));
    await queryClient.invalidateQueries({
      queryKey: queryKeys.projects.joinTokens(props.projectSlug),
    });
  },
  onError: (error) => {
    createError.value = messageFor(error);
  },
});

watch(
  () => props.show,
  (open) => {
    if (open) {
      duration.value = "7d";
      createdLink.value = null;
      createError.value = null;
      copyError.value = null;
    }
  },
  { immediate: true },
);

function createToken(): void {
  createError.value = null;
  createMutation.mutate();
}

async function copyLink(): Promise<void> {
  copyError.value = null;
  try {
    await navigator.clipboard.writeText(createdUrl.value);
    message.success(t("projects.copied"));
  } catch {
    copyError.value = t("errors.unknown");
  }
}
</script>

<template>
  <NModal
    :show="show"
    class="project-invite-modal"
    preset="card"
    :title="createdLink ? t('projects.createdLink') : t('projects.createJoinToken')"
    @update:show="emit('update:show', $event)"
  >
    <NFlex v-if="createdLink" vertical>
      <NInputGroup>
        <NInput class="project-invite-url" :value="createdUrl" readonly />
        <NButton class="project-invite-copy" @click="void copyLink()">
          {{ t("projects.copy") }}
        </NButton>
      </NInputGroup>
      <NText v-if="copyError" type="error">{{ copyError }}</NText>
    </NFlex>
    <NForm v-else :show-feedback="false" @submit.prevent="createToken">
      <NFlex vertical>
        <NFormItem :label="t('projects.duration')">
          <NSelect v-model:value="duration" :options="durationOptions" />
        </NFormItem>
        <NText v-if="createError" class="project-invite-error" type="error">
          {{ createError }}
        </NText>
        <NButton
          class="project-invite-submit"
          attr-type="submit"
          type="primary"
          block
          :loading="createMutation.isPending.value"
          :disabled="createMutation.isPending.value"
        >
          {{ t("projects.createJoinToken") }}
        </NButton>
      </NFlex>
    </NForm>
  </NModal>
</template>

<style scoped>
:global(.project-invite-modal) {
  width: min(32rem, calc(100vw - 32px));
}
</style>
