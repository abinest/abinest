<script setup lang="ts">
import { type Project } from "@abinest/contracts";
import { useInfiniteQuery } from "@tanstack/vue-query";
import { type DataTableColumns, NButton, NDataTable, NFlex, NText } from "naive-ui";
import { computed, h } from "vue";
import { useI18n } from "vue-i18n";
import { RouterLink, useRouter } from "vue-router";

import { projectsApi } from "@/api/projects.api";
import { queryKeys } from "@/api/query-keys";
import PageTitle from "@/components/page-title/PageTitle.vue";
import { useCanCreateProjects } from "@/composables/useCanCreateProjects";
import { useErrorMessage } from "@/composables/useErrorMessage";

const { t, locale } = useI18n();
const router = useRouter();
const { messageFor } = useErrorMessage();
const canCreate = useCanCreateProjects();

const projectsQuery = useInfiniteQuery({
  queryKey: queryKeys.projects.list,
  queryFn: ({ pageParam }) => projectsApi.list({ limit: 20, cursor: pageParam }),
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
});

const projects = computed(() => projectsQuery.data.value?.pages.flatMap((page) => page.data) ?? []);

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(locale.value, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function roleLabel(role: Project["membershipRole"]): string {
  return role === "ADMIN" ? t("projects.roleAdmin") : t("projects.roleMember");
}

const columns = computed<DataTableColumns<Project>>(() => [
  {
    title: t("projects.name"),
    key: "name",
    render(row) {
      return h(
        RouterLink,
        { to: { name: "project-detail", params: { slug: row.slug } } },
        () => row.name,
      );
    },
  },
  {
    title: t("projects.slug"),
    key: "slug",
  },
  {
    title: t("projects.role"),
    key: "membershipRole",
    render: (row) => roleLabel(row.membershipRole),
  },
  {
    title: t("users.createdAt"),
    key: "createdAt",
    render: (row) => formatDate(row.createdAt),
  },
  {
    title: t("projects.actions"),
    key: "actions",
    render(row) {
      if (row.membershipRole !== "ADMIN") {
        return null;
      }
      return h(
        NButton,
        {
          size: "small",
          onClick: () => {
            void router.push({ name: "project-members", params: { slug: row.slug } });
          },
        },
        () => t("projects.members"),
      );
    },
  },
]);

function openCreate(): void {
  void router.push({ name: "project-create" });
}

function loadMore(): void {
  void projectsQuery.fetchNextPage();
}
</script>

<template>
  <NFlex vertical>
    <NFlex justify="space-between" align="center">
      <PageTitle :title="t('projects.title')" />
      <NButton v-if="canCreate" type="primary" @click="openCreate">{{
        t("projects.create")
      }}</NButton>
    </NFlex>

    <NText v-if="projectsQuery.isError.value" type="error">
      {{ messageFor(projectsQuery.error.value) }}
    </NText>
    <NText v-else-if="projectsQuery.isPending.value" depth="3">{{ t("common.loading") }}</NText>
    <NDataTable v-else :columns="columns" :data="projects" :bordered="true">
      <template #empty>{{ t("projects.empty") }}</template>
    </NDataTable>

    <NButton
      v-if="projectsQuery.hasNextPage.value"
      :loading="projectsQuery.isFetchingNextPage.value"
      @click="loadMore"
    >
      {{ t("projects.loadMore") }}
    </NButton>
  </NFlex>
</template>
