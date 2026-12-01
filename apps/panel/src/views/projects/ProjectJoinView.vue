<script setup lang="ts">
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { NAlert, NButton, NFlex, NSkeleton, useMessage } from "naive-ui";
import { storeToRefs } from "pinia";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import { projectsApi } from "@/api/projects.api";
import { queryKeys } from "@/api/query-keys";
import EntryHeading from "@/components/layout/entry/EntryHeading.vue";
import EntryLogo from "@/components/layout/entry/EntryLogo.vue";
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
  <div
    v-if="previewQuery.isPending.value"
    role="status"
    aria-busy="true"
    :aria-label="t('common.loading')"
  >
    <NSkeleton class="join-mark" :width="56" :height="56" />
    <NSkeleton text :repeat="3" />
    <NSkeleton class="join-skeleton-action" height="40px" />
  </div>

  <template v-else-if="previewQuery.isError.value">
    <EntryHeading
      :title="t('projects.joinUnavailable')"
      :description="messageFor(previewQuery.error.value)"
    />
    <NFlex vertical :size="12">
      <NButton v-if="isAuthenticated" size="large" block @click="goToProjects">
        {{ t("projects.back") }}
      </NButton>
      <template v-else>
        <NButton type="primary" size="large" block @click="goToAuth('login')">
          {{ t("common.signIn") }}
        </NButton>
        <NButton
          v-if="access.registration === 'open'"
          size="large"
          block
          @click="goToAuth('register')"
        >
          {{ t("common.signUp") }}
        </NButton>
      </template>
    </NFlex>
  </template>

  <template v-else>
    <EntryLogo class="join-mark" />
    <EntryHeading
      :title="previewQuery.data.value?.projectName ?? ''"
      :description="isAuthenticated ? t('projects.joinBody') : signedOutHint"
    />

    <NFlex v-if="isAuthenticated" vertical :size="12">
      <NAlert v-if="joinError" type="error" role="alert">{{ joinError }}</NAlert>
      <NButton
        type="primary"
        size="large"
        block
        :loading="joinMutation.isPending.value"
        @click="join"
      >
        {{ t("projects.joinTitle") }}
      </NButton>
      <NButton quaternary size="large" block @click="goToProjects">
        {{ t("projects.back") }}
      </NButton>
    </NFlex>
    <NFlex v-else vertical :size="12">
      <NButton type="primary" size="large" block @click="goToAuth('login')">
        {{ t("common.signIn") }}
      </NButton>
      <NButton v-if="canSignUp" size="large" block @click="goToAuth('register')">
        {{ t("common.signUp") }}
      </NButton>
    </NFlex>
  </template>
</template>

<style scoped>
.join-mark {
  --logo-size: 56px;

  margin-bottom: 20px;
}

.join-skeleton-action {
  margin-top: 28px;
}
</style>
