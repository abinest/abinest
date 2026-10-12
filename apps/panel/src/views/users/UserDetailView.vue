<script setup lang="ts">
import { type UpdateAdminUserInput, type UserRole, userRoleSchema } from "@app/contracts";
import { Loader2Icon } from "@lucide/vue";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";

import { queryKeys } from "@/api/query-keys";
import { usersApi } from "@/api/users.api";
import { ComboboxSelect } from "@/components/combobox-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useErrorToast } from "@/composables/useErrorToast";

const { t } = useI18n();
const route = useRoute();
const queryClient = useQueryClient();
const { show: showError } = useErrorToast();

const userId = computed(() => String(route.params.id));
const name = ref("");
const role = ref<UserRole>("USER");

const roleOptions = computed(() => [
  { value: "USER" as const, label: t("users.roleUser") },
  { value: "ADMIN" as const, label: t("users.roleAdmin") },
]);

const userQuery = useQuery({
  queryKey: computed(() => queryKeys.users.detail(userId.value)),
  queryFn: () => usersApi.get(userId.value),
});

const loadedEmail = computed(() => userQuery.data.value?.email ?? "");

watch(
  () => userQuery.data.value,
  (user) => {
    if (!user) {
      return;
    }
    name.value = user.name ?? "";
    role.value = user.role;
  },
  { immediate: true },
);

const updateUser = useMutation({
  mutationFn: (input: UpdateAdminUserInput) => usersApi.update(userId.value, input),
  onSuccess: async (user) => {
    queryClient.setQueryData(queryKeys.users.detail(user.id), user);
    await queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
  },
  onError: (error: unknown) => {
    showError(error);
  },
});

function onSubmit(): void {
  const trimmed = name.value.trim();
  if (trimmed.length > 120 || !userRoleSchema.safeParse(role.value).success) {
    return;
  }

  updateUser.mutate({
    name: trimmed.length > 0 ? trimmed : null,
    role: role.value,
  });
}
</script>

<template>
  <div class="mx-auto max-w-lg space-y-6">
    <div class="space-y-2">
      <RouterLink
        :to="{ name: 'users' }"
        class="text-muted-foreground text-sm underline-offset-4 hover:underline"
      >
        {{ t("users.back") }}
      </RouterLink>
      <h1 class="text-2xl font-semibold tracking-tight">{{ t("users.detailTitle") }}</h1>
    </div>

    <p v-if="userQuery.isPending.value" class="text-muted-foreground text-sm">
      {{ t("common.loading") }}
    </p>
    <p v-else-if="userQuery.isError.value" class="text-destructive text-sm">
      {{ t("errors.USER_NOT_FOUND") }}
    </p>

    <form v-else class="space-y-4" @submit.prevent="onSubmit">
      <div class="space-y-2">
        <Label for="user-email">{{ t("common.email") }}</Label>
        <Input id="user-email" :model-value="loadedEmail" disabled />
      </div>

      <div class="space-y-2">
        <Label for="user-name">{{ t("users.name") }}</Label>
        <Input id="user-name" v-model="name" autocomplete="off" />
        <p class="text-muted-foreground text-xs">{{ t("users.clearName") }}</p>
      </div>

      <div class="space-y-2">
        <Label for="user-role">{{ t("users.role") }}</Label>
        <ComboboxSelect
          id="user-role"
          v-model="role"
          :options="roleOptions"
          :placeholder="t('users.searchRole')"
          :empty-text="t('users.roleEmpty')"
        />
      </div>

      <Button type="submit" :disabled="updateUser.isPending.value">
        <Loader2Icon v-if="updateUser.isPending.value" class="size-4 animate-spin" />
        {{ t("common.save") }}
      </Button>
    </form>
  </div>
</template>
