<script setup lang="ts">
import { FolderKanbanIcon } from "@lucide/vue";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { NAvatar, NButton, NCard, NFlex, NH1, NSpin, NText, useMessage } from "naive-ui";
import { storeToRefs } from "pinia";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import { projectsApi } from "@/api/projects.api";
import { queryKeys } from "@/api/query-keys";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { usePublicSettings } from "@/composables/usePublicSettings";
import { useAuthStore } from "@/stores/auth.store";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const queryClient = useQueryClient();
const message = useMessage();
const { messageFor } = useErrorMessage();
const { access } = usePublicSettings();
const { isAuthenticated } = storeToRefs(useAuthStore());

const token = computed(() => String(route.params.token));
const joinError = ref<string | null>(null);

const canSignUp = computed(() => access.value.registration !== "closed");
const signedOutHint = computed(() =>
  canSignUp.value ? t("projects.joinSignInRequired") : t("projects.joinSignInOnly"),
);

const previewQuery = useQuery({
  queryKey: computed(() => queryKeys.joinTokens.preview(token.value)),
  queryFn: () => projectsApi.previewJoinToken(token.value),
  retry: false,
});

const joinMutation = useMutation({
  mutationFn: () => projectsApi.acceptJoinToken(token.value),
  onSuccess: async (project) => {
    joinError.value = null;
    message.success(t("projects.joined"));
    await queryClient.invalidateQueries({ queryKey: queryKeys.projects.list });
    await router.push({ name: "project-detail", params: { slug: project.slug } });
  },
  onError: (error) => {
    joinError.value = messageFor(error);
  },
});

function join(): void {
  joinError.value = null;
  joinMutation.mutate();
}

function goToProjects(): void {
  void router.push({ name: "projects" });
}

function goToAuth(name: "login" | "register"): void {
  void router.push({ name, query: { redirect: route.fullPath } });
}
</script>

<template>
  <NCard content-class="join-card-content">
    <NFlex
      v-if="previewQuery.isPending.value"
      class="join-state"
      vertical
      align="center"
      justify="center"
      :size="16"
    >
      <NSpin size="large" />
      <NText depth="3">{{ t("common.loading") }}</NText>
    </NFlex>

    <NFlex
      v-else-if="previewQuery.isError.value"
      class="join-state join-state--centered"
      vertical
      align="center"
      justify="center"
      :size="16"
    >
      <NText class="join-unavailable" strong>{{ t("projects.joinUnavailable") }}</NText>
      <NText type="error">{{ messageFor(previewQuery.error.value) }}</NText>
      <NButton v-if="isAuthenticated" @click="goToProjects">{{ t("projects.back") }}</NButton>
      <template v-else>
        <NButton type="primary" @click="goToAuth('login')">{{ t("common.signIn") }}</NButton>
        <NButton v-if="access.registration === 'open'" @click="goToAuth('register')">
          {{ t("common.signUp") }}
        </NButton>
      </template>
    </NFlex>

    <NFlex v-else vertical :size="28">
      <NFlex class="join-intro" vertical align="center" :size="12">
        <NAvatar round :size="64">
          <FolderKanbanIcon :size="28" />
        </NAvatar>
        <NText class="join-eyebrow" depth="3">
          {{ t("projects.joinEyebrow") }}
        </NText>
        <NH1 class="join-title">
          {{ previewQuery.data.value?.projectName }}
        </NH1>
        <NText class="join-description" depth="3" tag="p">
          {{ isAuthenticated ? t("projects.joinBody") : signedOutHint }}
        </NText>
      </NFlex>

      <NFlex v-if="isAuthenticated" vertical :size="12">
        <NText v-if="joinError" class="join-error" type="error">{{ joinError }}</NText>
        <NButton
          type="primary"
          size="large"
          block
          :loading="joinMutation.isPending.value"
          @click="join"
        >
          {{ t("projects.joinTitle") }}
        </NButton>
        <NButton quaternary block @click="goToProjects">{{ t("projects.back") }}</NButton>
      </NFlex>
      <NFlex v-else vertical :size="12">
        <NButton type="primary" size="large" block @click="goToAuth('login')">
          {{ t("common.signIn") }}
        </NButton>
        <NButton v-if="canSignUp" size="large" block @click="goToAuth('register')">
          {{ t("common.signUp") }}
        </NButton>
      </NFlex>
    </NFlex>
  </NCard>
</template>

<style scoped>
:deep(.join-card-content) {
  padding: 40px 32px;
}

.join-state {
  min-height: 16rem;
}

.join-state--centered,
.join-intro,
.join-error {
  text-align: center;
}

.join-unavailable {
  font-size: 1.25rem;
}

.join-eyebrow {
  font-size: 0.75rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.join-title {
  margin: 0;
  font-size: 1.75rem;
  line-height: 1.3;
}

.join-description {
  margin: 0;
}
</style>
