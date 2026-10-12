<script setup lang="ts">
import { type UserRole } from "@app/contracts";
import { useInfiniteQuery } from "@tanstack/vue-query";
import { refDebounced } from "@vueuse/core";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import { queryKeys } from "@/api/query-keys";
import { usersApi } from "@/api/users.api";
import { ComboboxSelect } from "@/components/combobox-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useErrorToast } from "@/composables/useErrorToast";

const { t, locale } = useI18n();
const { messageFor } = useErrorToast();

const email = ref("");
const debouncedEmail = refDebounced(email, 300);
const role = ref<UserRole | null>(null);

const roleFilterOptions = computed(() => [
  { value: null, label: t("users.allRoles") },
  { value: "USER" as const, label: t("users.roleUser") },
  { value: "ADMIN" as const, label: t("users.roleAdmin") },
]);

const filters = computed(() => ({
  email: debouncedEmail.value.trim() || undefined,
  role: role.value ?? undefined,
}));

const usersQuery = useInfiniteQuery({
  queryKey: computed(() => queryKeys.users.list(filters.value)),
  queryFn: ({ pageParam }) =>
    usersApi.list({
      limit: 20,
      cursor: pageParam,
      email: filters.value.email,
      role: filters.value.role,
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
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <div class="space-y-1">
      <h1 class="text-2xl font-semibold tracking-tight">{{ t("users.title") }}</h1>
    </div>

    <div class="flex flex-col gap-4 sm:flex-row sm:items-end">
      <div class="flex-1 space-y-2">
        <Label for="user-email-filter">{{ t("users.filterEmail") }}</Label>
        <Input id="user-email-filter" v-model="email" type="search" autocomplete="off" />
      </div>
      <div class="w-full space-y-2 sm:w-48">
        <Label for="user-role-filter">{{ t("users.filterRole") }}</Label>
        <ComboboxSelect
          id="user-role-filter"
          v-model="role"
          :options="roleFilterOptions"
          :placeholder="t('users.searchRole')"
          :empty-text="t('users.roleEmpty')"
        />
      </div>
    </div>

    <p v-if="usersQuery.isError.value" class="text-destructive text-sm">
      {{ messageFor(usersQuery.error.value) }}
    </p>
    <p v-else-if="usersQuery.isPending.value" class="text-muted-foreground text-sm">
      {{ t("common.loading") }}
    </p>

    <div v-else class="bg-card rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{{ t("common.email") }}</TableHead>
            <TableHead>{{ t("users.name") }}</TableHead>
            <TableHead>{{ t("users.role") }}</TableHead>
            <TableHead>{{ t("users.emailVerified") }}</TableHead>
            <TableHead>{{ t("users.createdAt") }}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-if="users.length === 0">
            <TableCell colspan="5" class="text-muted-foreground py-8 text-center">
              {{ t("users.empty") }}
            </TableCell>
          </TableRow>
          <TableRow v-for="user in users" :key="user.id">
            <TableCell>
              <RouterLink
                :to="{ name: 'user-detail', params: { id: user.id } }"
                class="font-medium underline-offset-4 hover:underline"
              >
                {{ user.email }}
              </RouterLink>
            </TableCell>
            <TableCell>{{ user.name ?? "—" }}</TableCell>
            <TableCell>{{ roleLabel(user.role) }}</TableCell>
            <TableCell>
              {{ user.emailVerified ? t("users.verified") : t("users.unverified") }}
            </TableCell>
            <TableCell>{{ formatDate(user.createdAt) }}</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>

    <Button
      v-if="usersQuery.hasNextPage.value"
      variant="outline"
      :disabled="usersQuery.isFetchingNextPage.value"
      @click="usersQuery.fetchNextPage()"
    >
      {{ t("users.loadMore") }}
    </Button>
  </div>
</template>
