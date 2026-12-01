<script setup lang="ts">
import {
  allowedJoinTokenDurations,
  ErrorCode,
  type JoinToken,
  type JoinTokenDuration,
} from "@abinest/contracts";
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
import { usePublicSettings } from "@/composables/usePublicSettings";
import { joinUrl } from "@/lib/join-url";
import { normalizeError } from "@/lib/problem-detail";

const props = defineProps<{
  show: boolean;
  projectSlug: string;
}>();

const emit = defineEmits<{
  "update:show": [value: boolean];
}>();

const { t } = useI18n();
const router = useRouter();
const message = useMessage();
const queryClient = useQueryClient();
const { messageFor } = useErrorMessage();
const { access, refresh: refreshPublicSettings } = usePublicSettings();

const durations = computed(() => allowedJoinTokenDurations(access.value.maxJoinLinkDuration));

function preferredDuration(): JoinTokenDuration {
  // The list runs longest first and always holds at least "1h".
  return durations.value.includes("7d") ? "7d" : (durations.value[0] ?? "1h");
}

const duration = ref<JoinTokenDuration>(preferredDuration());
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
  durations.value.map((value) => ({ value, label: durationLabels.value[value] })),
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
  onError: async (error) => {
    createError.value = messageFor(error);
    if (normalizeError(error).code === ErrorCode.JOIN_LINK_DURATION_NOT_ALLOWED) {
      await refreshPublicSettings();
    }
  },
});

// The limit can arrive or tighten while the dialog is open.
watch(durations, (offered) => {
  if (!offered.includes(duration.value)) {
    duration.value = preferredDuration();
  }
});

watch(
  () => props.show,
  (open) => {
    if (open) {
      duration.value = preferredDuration();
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
