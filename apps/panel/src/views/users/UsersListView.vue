<script setup lang="ts">
import { type AdminUser, type UserRole } from "@abinest/contracts";
import { useInfiniteQuery } from "@tanstack/vue-query";
import { refDebounced } from "@vueuse/core";
import {
  type DataTableColumns,
  NButton,
  NDataTable,
  NFlex,
  NForm,
  NFormItem,
  NInput,
  NSelect,
  NText,
} from "naive-ui";
import { computed, h, reactive, toRef } from "vue";
import { useI18n } from "vue-i18n";
import { RouterLink } from "vue-router";

import { queryKeys } from "@/api/query-keys";
import { usersApi } from "@/api/users.api";
import PageTitle from "@/components/page-title/PageTitle.vue";
import PresenceIndicator from "@/components/presence/PresenceIndicator.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";

const { t, locale } = useI18n();
const { messageFor } = useErrorMessage();

const filters = reactive<{ email: string; role: UserRole | null }>({
  email: "",
  role: null,
});
const debouncedEmail = refDebounced(toRef(filters, "email"), 300);

const roleFilterOptions = computed(() => [
  { value: "USER" as const, label: t("users.roleUser") },
  { value: "ADMIN" as const, label: t("users.roleAdmin") },
]);

const queryFilters = computed(() => ({
  email: debouncedEmail.value.trim() || undefined,
  role: filters.role ?? undefined,
}));

const usersQuery = useInfiniteQuery({
  queryKey: computed(() => queryKeys.users.list(queryFilters.value)),
  queryFn: ({ pageParam }) =>
    usersApi.list({
      limit: 20,
      cursor: pageParam,
      email: queryFilters.value.email,
      role: queryFilters.value.role,
    }),
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
});

const users = computed(() => usersQuery.data.value?.pages.flatMap((page) => page.data) ?? []);

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(locale.value, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function roleLabel(value: UserRole): string {
  return value === "ADMIN" ? t("users.roleAdmin") : t("users.roleUser");
}

const columns = computed<DataTableColumns<AdminUser>>(() => [
  {
    title: t("presence.status"),
    key: "presence",
    width: 56,
    render(row) {
      return h(PresenceIndicator, { userId: row.id }, () =>
        h(PersonAvatar, {
          person: {
            id: row.id,
            name: row.name ?? null,
            email: row.email,
          },
          size: 24,
        }),
      );
    },
  },
  {
    title: t("common.email"),
    key: "email",
    render(row) {
      return h(
        RouterLink,
        { to: { name: "user-detail", params: { id: row.id } } },
        () => row.email,
      );
    },
  },
  {
    title: t("users.name"),
    key: "name",
    render: (row) => row.name ?? "—",
  },
  {
    title: t("users.role"),
    key: "role",
    render: (row) => roleLabel(row.role),
  },
  {
    title: t("users.emailVerified"),
    key: "emailVerified",
    render: (row) => (row.emailVerified ? t("users.verified") : t("users.unverified")),
  },
  {
    title: t("users.createdAt"),
    key: "createdAt",
    render: (row) => formatDate(row.createdAt),
  },
]);

function loadMore(): void {
  void usersQuery.fetchNextPage();
}
</script>

<template>
  <NFlex vertical>
    <PageTitle :title="t('users.title')" />
    <NForm inline :model="filters" :show-feedback="false">
      <NFormItem path="email" :label="t('users.filterEmail')">
        <NInput
          v-model:value="filters.email"
          placeholder=""
          :input-props="{ type: 'search', autocomplete: 'off' }"
        />
      </NFormItem>
      <NFormItem path="role" :label="t('users.filterRole')">
        <NSelect
          v-model:value="filters.role"
          class="role-filter"
          :options="roleFilterOptions"
          clearable
          :placeholder="t('users.allRoles')"
        />
      </NFormItem>
    </NForm>

    <NText v-if="usersQuery.isError.value" type="error">
      {{ messageFor(usersQuery.error.value) }}
    </NText>
    <NText v-else-if="usersQuery.isPending.value" depth="3">{{ t("common.loading") }}</NText>
    <NDataTable v-else :columns="columns" :data="users" :bordered="true">
      <template #empty>{{ t("users.empty") }}</template>
    </NDataTable>

    <NButton
      v-if="usersQuery.hasNextPage.value"
      :loading="usersQuery.isFetchingNextPage.value"
      @click="loadMore"
    >
      {{ t("users.loadMore") }}
    </NButton>
  </NFlex>
</template>

<style scoped>
.role-filter {
  min-width: 12rem;
}
</style>
