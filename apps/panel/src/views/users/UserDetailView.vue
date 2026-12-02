<script setup lang="ts">
import {
  type UpdateAdminUserInput,
  type UserRole,
  updateAdminUserSchema,
} from "@abinest/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import {
  type FormInst,
  NButton,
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
import { useRoute } from "vue-router";
import { z } from "zod";

import { queryKeys } from "@/api/query-keys";
import { usersApi } from "@/api/users.api";
import PageTitle from "@/components/page-title/PageTitle.vue";
import PresenceIndicator from "@/components/presence/PresenceIndicator.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useZodFieldRule } from "@/composables/useZodForm";

const nameFieldSchema = z.string().trim().max(120);

const { t } = useI18n();
const route = useRoute();
const queryClient = useQueryClient();
const message = useMessage();
const { messageFor } = useErrorMessage();

const userId = computed(() => String(route.params.id));
const formRef = ref<FormInst | null>(null);
const writeError = ref<string | null>(null);
const model = reactive<{ name: string; role: UserRole }>({
  name: "",
  role: "USER",
});

const roleOptions = computed(() => [
  { value: "USER" as const, label: t("users.roleUser") },
  { value: "ADMIN" as const, label: t("users.roleAdmin") },
]);

const rules = {
  name: useZodFieldRule(nameFieldSchema, "name"),
};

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
    model.name = user.name ?? "";
    model.role = user.role;
  },
  { immediate: true },
);

const updateUser = useMutation({
  mutationFn: (input: UpdateAdminUserInput) => usersApi.update(userId.value, input),
  onSuccess: async (user) => {
    writeError.value = null;
    message.success(t("users.saved"));
    queryClient.setQueryData(queryKeys.users.detail(user.id), user);
    await queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
  },
  onError: (error: unknown) => {
    writeError.value = messageFor(error);
  },
});

const verifyEmail = useMutation({
  mutationFn: () => usersApi.verifyEmail(userId.value),
  onSuccess: async (user) => {
    writeError.value = null;
    message.success(t("users.verifiedMarked"));
    queryClient.setQueryData(queryKeys.users.detail(user.id), user);
    await queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
  },
  onError: (error: unknown) => {
    writeError.value = messageFor(error);
  },
});

async function onSubmit(): Promise<void> {
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }

  const trimmed = model.name.trim();
  const parsed = updateAdminUserSchema.safeParse({
    name: trimmed.length > 0 ? trimmed : null,
    role: model.role,
  });
  if (!parsed.success) {
    return;
  }

  writeError.value = null;
  updateUser.mutate(parsed.data);
}
</script>

<template>
  <NForm ref="formRef" :model="model" :rules="rules" @submit.prevent="onSubmit">
    <PageTitle :title="t('users.detailTitle')">
      <template #leading>
        <RouterLink :to="{ name: 'users' }">{{ t("users.back") }}</RouterLink>
      </template>
    </PageTitle>

    <NText v-if="userQuery.isPending.value" depth="3">{{ t("common.loading") }}</NText>
    <NText v-else-if="userQuery.isError.value" type="error">{{ t("errors.USER_NOT_FOUND") }}</NText>

    <template v-else>
      <NFlex class="user-detail-presence" align="center" :size="12" :wrap="false">
        <PresenceIndicator :user-id="userId" show-label>
          <PersonAvatar
            :person="{
              id: userId,
              name: model.name || null,
              email: loadedEmail,
            }"
            :size="40"
          />
        </PresenceIndicator>
      </NFlex>

      <NFormItem :label="t('common.email')">
        <NInput :value="loadedEmail" placeholder="" disabled />
      </NFormItem>

      <NFormItem path="name" :label="t('users.name')">
        <NInput v-model:value="model.name" placeholder="" :input-props="{ autocomplete: 'off' }" />
      </NFormItem>

      <NFormItem :label="t('users.emailVerified')">
        <NFlex class="user-detail-verification" align="center" :size="12">
          <NText>{{
            userQuery.data.value?.emailVerified ? t("users.verified") : t("users.unverified")
          }}</NText>
          <NButton
            v-if="userQuery.data.value && !userQuery.data.value.emailVerified"
            class="user-detail-verify"
            secondary
            :loading="verifyEmail.isPending.value"
            @click="verifyEmail.mutate()"
          >
            {{ t("users.markVerified") }}
          </NButton>
        </NFlex>
      </NFormItem>

      <NFormItem path="role" :label="t('users.role')">
        <NSelect v-model:value="model.role" :options="roleOptions" />
      </NFormItem>

      <NText v-if="writeError" type="error">{{ writeError }}</NText>

      <NButton attr-type="submit" type="primary" :loading="updateUser.isPending.value">
        {{ t("common.save") }}
      </NButton>
    </template>
  </NForm>
</template>

<style scoped>
.user-detail-presence {
  margin-bottom: 16px;
}
</style>
