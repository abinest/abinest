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
import { useAuthStore } from "@/stores/auth.store";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const queryClient = useQueryClient();
const message = useMessage();
const { messageFor } = useErrorMessage();
const { isAuthenticated } = storeToRefs(useAuthStore());

const token = computed(() => String(route.params.token));
const joinError = ref<string | null>(null);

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
  <NCard content-style="padding: 40px 32px">
    <NFlex
      v-if="previewQuery.isPending.value"
      vertical
      align="center"
      justify="center"
      :size="16"
      style="min-height: 16rem"
    >
      <NSpin size="large" />
      <NText depth="3">{{ t("common.loading") }}</NText>
    </NFlex>

    <NFlex
      v-else-if="previewQuery.isError.value"
      vertical
      align="center"
      justify="center"
      :size="16"
      style="min-height: 16rem; text-align: center"
    >
      <NText strong style="font-size: 1.25rem">{{ t("projects.joinUnavailable") }}</NText>
      <NText type="error">{{ messageFor(previewQuery.error.value) }}</NText>
      <NButton v-if="isAuthenticated" @click="goToProjects">{{ t("projects.back") }}</NButton>
      <template v-else>
        <NButton type="primary" @click="goToAuth('login')">{{ t("common.signIn") }}</NButton>
        <NButton @click="goToAuth('register')">{{ t("common.signUp") }}</NButton>
      </template>
    </NFlex>

    <NFlex v-else vertical :size="28">
      <NFlex vertical align="center" :size="12" style="text-align: center">
        <NAvatar round :size="64">
          <FolderKanbanIcon :size="28" />
        </NAvatar>
        <NText
          depth="3"
          style="font-size: 0.75rem; letter-spacing: 0.14em; text-transform: uppercase"
        >
          {{ t("projects.joinEyebrow") }}
        </NText>
        <NH1 style="margin: 0; font-size: 1.75rem; line-height: 1.3">
          {{ previewQuery.data.value?.projectName }}
        </NH1>
        <NText depth="3" tag="p" style="margin: 0">
          {{ isAuthenticated ? t("projects.joinBody") : t("projects.joinSignInRequired") }}
        </NText>
      </NFlex>

      <NFlex v-if="isAuthenticated" vertical :size="12">
        <NText v-if="joinError" type="error" style="text-align: center">{{ joinError }}</NText>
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
        <NButton size="large" block @click="goToAuth('register')">
          {{ t("common.signUp") }}
        </NButton>
      </NFlex>
    </NFlex>
  </NCard>
</template>
