<script setup lang="ts">
import {
  type ChangePasswordInput,
  type UpdateProfileInput,
  changePasswordSchema,
  updateProfileSchema,
} from "@app/contracts";
import { useMutation } from "@tanstack/vue-query";
import {
  type FormInst,
  NAvatar,
  NButton,
  NCard,
  NFlex,
  NForm,
  NFormItem,
  NInput,
  NText,
  NUpload,
  type UploadCustomRequestOptions,
  useMessage,
} from "naive-ui";
import { storeToRefs } from "pinia";
import { computed, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { z } from "zod";

import { authApi } from "@/api/auth.api";
import PageTitle from "@/components/page-title/PageTitle.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useZodFieldRule } from "@/composables/useZodForm";
import { useAuthStore } from "@/stores/auth.store";

const nameFieldSchema = z.string().trim().max(120);
const currentPasswordSchema = changePasswordSchema.shape.currentPassword;
const newPasswordSchema = changePasswordSchema.shape.newPassword;

const { t } = useI18n();
const message = useMessage();
const { messageFor } = useErrorMessage();
const auth = useAuthStore();
const { user } = storeToRefs(auth);

const nameFormRef = ref<FormInst | null>(null);
const passwordFormRef = ref<FormInst | null>(null);
const nameWriteError = ref<string | null>(null);
const passwordWriteError = ref<string | null>(null);
const avatarWriteError = ref<string | null>(null);
const fileInputBusy = ref(false);

const nameModel = reactive({ name: "" });
const passwordModel = reactive({
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
});

const initials = computed(() => {
  const name = user.value?.name?.trim() ?? "";
  const source = name.length > 0 ? name : (user.value?.email ?? "");
  const parts = source.split(/[\s@.]+/).filter((part: string) => part.length > 0);
  const first = parts[0]?.charAt(0) ?? "";
  const second = parts[1]?.charAt(0) ?? parts[0]?.charAt(1) ?? "";
  return `${first}${second}`.toUpperCase();
});

const hasAvatar = computed(() => user.value?.avatarUpdatedAt != null);

/** Cookie session → browser sends `sid` on this URL; no blob fetch. */
const avatarSrc = computed(() => {
  const stamp = user.value?.avatarUpdatedAt;
  if (stamp == null) {
    return undefined;
  }
  return authApi.avatarUrl("sm", stamp);
});

const nameRules = {
  name: useZodFieldRule(nameFieldSchema, "name"),
};

const passwordRules = {
  currentPassword: useZodFieldRule(currentPasswordSchema, "password"),
  newPassword: useZodFieldRule(newPasswordSchema, "password"),
  confirmPassword: {
    trigger: ["blur", "input"],
    validator(_rule: unknown, value: string) {
      if (value === passwordModel.newPassword) {
        return true;
      }
      return new Error(t("profile.passwordMismatch"));
    },
  },
};

watch(
  () => user.value,
  (next) => {
    if (!next) {
      return;
    }
    nameModel.name = next.name ?? "";
  },
  { immediate: true },
);

const updateName = useMutation({
  mutationFn: (input: UpdateProfileInput) => authApi.updateProfile(input),
  onSuccess: (next) => {
    nameWriteError.value = null;
    auth.setUser(next);
    message.success(t("profile.nameSaved"));
  },
  onError: (error: unknown) => {
    nameWriteError.value = messageFor(error);
  },
});

const changePassword = useMutation({
  mutationFn: (input: ChangePasswordInput) => authApi.changePassword(input),
  onSuccess: () => {
    passwordWriteError.value = null;
    passwordModel.currentPassword = "";
    passwordModel.newPassword = "";
    passwordModel.confirmPassword = "";
    message.success(t("profile.passwordChanged"));
  },
  onError: (error: unknown) => {
    passwordWriteError.value = messageFor(error);
  },
});

const uploadAvatar = useMutation({
  mutationFn: (file: File) => authApi.uploadAvatar(file),
  onSuccess: (next) => {
    avatarWriteError.value = null;
    auth.setUser(next);
    message.success(t("profile.avatarUploaded"));
  },
  onError: (error: unknown) => {
    avatarWriteError.value = messageFor(error);
  },
});

const removeAvatar = useMutation({
  mutationFn: () => authApi.deleteAvatar(),
  onSuccess: async () => {
    avatarWriteError.value = null;
    await auth.fetchMe();
    message.success(t("profile.avatarRemoved"));
  },
  onError: (error: unknown) => {
    avatarWriteError.value = messageFor(error);
  },
});

async function onSubmitName(): Promise<void> {
  try {
    await nameFormRef.value?.validate();
  } catch {
    return;
  }

  const trimmed = nameModel.name.trim();
  const parsed = updateProfileSchema.safeParse({
    name: trimmed.length > 0 ? trimmed : null,
  });
  if (!parsed.success) {
    return;
  }

  nameWriteError.value = null;
  updateName.mutate(parsed.data);
}

async function onSubmitPassword(): Promise<void> {
  try {
    await passwordFormRef.value?.validate();
  } catch {
    return;
  }

  const parsed = changePasswordSchema.safeParse({
    currentPassword: passwordModel.currentPassword,
    newPassword: passwordModel.newPassword,
  });
  if (!parsed.success) {
    return;
  }

  passwordWriteError.value = null;
  changePassword.mutate(parsed.data);
}

function onAvatarRequest(options: UploadCustomRequestOptions): void {
  const file = options.file.file;
  if (!(file instanceof File)) {
    options.onError();
    return;
  }
  fileInputBusy.value = true;
  uploadAvatar.mutate(file, {
    onSettled: () => {
      fileInputBusy.value = false;
      options.onFinish();
    },
    onError: () => {
      options.onError();
    },
  });
}
</script>

<template>
  <NFlex vertical :size="16">
    <PageTitle :title="t('profile.title')" :description="t('profile.description')" />

    <NCard :title="t('profile.identityTitle')">
      <NFlex vertical :size="16">
        <NFlex align="center" :size="16">
          <!-- Default slot with children suppresses `src` in Naive Avatar; use #fallback. -->
          <NAvatar round :size="72" :src="avatarSrc">
            <template v-if="!avatarSrc">{{ initials }}</template>
            <template #fallback>{{ initials }}</template>
          </NAvatar>
          <NFlex vertical :size="8">
            <NUpload
              accept="image/jpeg,image/png,image/gif,image/webp"
              :show-file-list="false"
              :custom-request="onAvatarRequest"
              directory-dnd
            >
              <NButton :loading="fileInputBusy || uploadAvatar.isPending.value">
                {{ t("profile.uploadAvatar") }}
              </NButton>
            </NUpload>
            <NButton
              v-if="hasAvatar"
              quaternary
              :loading="removeAvatar.isPending.value"
              @click="removeAvatar.mutate()"
            >
              {{ t("profile.removeAvatar") }}
            </NButton>
          </NFlex>
        </NFlex>
        <NText v-if="avatarWriteError" type="error">{{ avatarWriteError }}</NText>

        <NFormItem :label="t('common.email')">
          <NInput :value="user?.email ?? ''" disabled />
        </NFormItem>

        <NForm
          ref="nameFormRef"
          :model="nameModel"
          :rules="nameRules"
          @submit.prevent="onSubmitName"
        >
          <NFormItem path="name" :label="t('common.name')">
            <NInput
              v-model:value="nameModel.name"
              :placeholder="t('profile.nameHint')"
              :input-props="{ autocomplete: 'name' }"
            />
          </NFormItem>
          <NText v-if="nameWriteError" type="error">{{ nameWriteError }}</NText>
          <NButton attr-type="submit" type="primary" :loading="updateName.isPending.value">
            {{ t("common.save") }}
          </NButton>
        </NForm>
      </NFlex>
    </NCard>

    <NCard :title="t('profile.securityTitle')">
      <NForm
        ref="passwordFormRef"
        :model="passwordModel"
        :rules="passwordRules"
        @submit.prevent="onSubmitPassword"
      >
        <NFormItem path="currentPassword" :label="t('profile.currentPassword')">
          <NInput
            v-model:value="passwordModel.currentPassword"
            type="password"
            show-password-on="click"
            :input-props="{ autocomplete: 'current-password' }"
          />
        </NFormItem>
        <NFormItem path="newPassword" :label="t('profile.newPassword')">
          <NInput
            v-model:value="passwordModel.newPassword"
            type="password"
            show-password-on="click"
            :input-props="{ autocomplete: 'new-password' }"
          />
        </NFormItem>
        <NFormItem path="confirmPassword" :label="t('profile.confirmPassword')">
          <NInput
            v-model:value="passwordModel.confirmPassword"
            type="password"
            show-password-on="click"
            :input-props="{ autocomplete: 'new-password' }"
          />
        </NFormItem>
        <NText v-if="passwordWriteError" type="error">{{ passwordWriteError }}</NText>
        <NButton attr-type="submit" type="primary" :loading="changePassword.isPending.value">
          {{ t("profile.changePassword") }}
        </NButton>
      </NForm>
    </NCard>
  </NFlex>
</template>
