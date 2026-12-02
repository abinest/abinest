<script setup lang="ts">
import {
  type ChangePasswordInput,
  evaluatePasswordPolicy,
  type UpdateProfileInput,
  changePasswordSchema,
  updateProfileSchema,
  UPLOAD_PRESETS,
} from "@abinest/contracts";
import { useMutation } from "@tanstack/vue-query";
import {
  type FormInst,
  NAvatar,
  NButton,
  NCard,
  NFlex,
  NForm,
  NFormItem,
  NGi,
  NGrid,
  NInput,
  NTag,
  NText,
  NUpload,
  type UploadFileInfo,
  useMessage,
} from "naive-ui";
import { storeToRefs } from "pinia";
import { computed, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { z } from "zod";

import { authApi } from "@/api/auth.api";
import PasswordRules from "@/components/auth/PasswordRules.vue";
import PageTitle from "@/components/page-title/PageTitle.vue";
import AvatarCropDialog from "@/components/profile/AvatarCropDialog.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { usePublicSettings } from "@/composables/usePublicSettings";
import { useZodFieldRule } from "@/composables/useZodForm";
import { passwordViolationsOf } from "@/lib/password-violations";
import { useAuthStore } from "@/stores/auth.store";

const nameFieldSchema = z.string().trim().max(120);
const currentPasswordSchema = changePasswordSchema.shape.currentPassword;
const newPasswordSchema = changePasswordSchema.shape.newPassword;

const { t, locale } = useI18n();
const message = useMessage();
const { messageFor } = useErrorMessage();
const auth = useAuthStore();
const { user } = storeToRefs(auth);

const nameFormRef = ref<FormInst | null>(null);
const passwordFormRef = ref<FormInst | null>(null);
const nameWriteError = ref<string | null>(null);
const passwordWriteError = ref<string | null>(null);
const passwordHistoryRejected = ref(false);
const { passwordPolicy } = usePublicSettings();
const avatarWriteError = ref<string | null>(null);
const cropOpen = ref(false);
const cropFile = ref<File | null>(null);
const cropError = ref<string | null>(null);
const uploadKey = ref(0);

const allowedAvatarTypes = new Set<string>(UPLOAD_PRESETS.image.mimeTypes);
const avatarAccept = UPLOAD_PRESETS.image.mimeTypes.join(",");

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

const roleLabel = computed(() =>
  user.value?.role === "ADMIN" ? t("users.roleAdmin") : t("users.roleUser"),
);

const memberSinceLabel = computed(() => {
  const raw = user.value?.createdAt;
  if (raw == null) {
    return null;
  }
  const date = new Intl.DateTimeFormat(locale.value, { dateStyle: "medium" }).format(new Date(raw));
  return t("profile.memberSince", { date });
});

const emailUnverified = computed(() => user.value?.emailVerified === false);

const nameRules = {
  name: useZodFieldRule(nameFieldSchema, "name"),
};

const passwordRules = {
  currentPassword: useZodFieldRule(currentPasswordSchema, "password"),
  newPassword: useZodFieldRule(
    newPasswordSchema.refine(
      (value) => evaluatePasswordPolicy(passwordPolicy.value, value).length === 0,
    ),
    "password",
  ),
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
    passwordHistoryRejected.value = false;
    message.success(t("profile.passwordChanged"));
    void auth.fetchMe();
  },
  onError: (error: unknown) => {
    passwordWriteError.value = messageFor(error);
    passwordHistoryRejected.value = passwordViolationsOf(error).includes("history");
  },
});

const uploadAvatar = useMutation({
  mutationFn: (file: File) => authApi.uploadAvatar(file),
  onSuccess: (next) => {
    avatarWriteError.value = null;
    cropError.value = null;
    auth.setUser(next);
    cropOpen.value = false;
    message.success(t("profile.avatarUploaded"));
  },
  onError: (error: unknown) => {
    cropError.value = messageFor(error);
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

function onAvatarChange(payload: { file: UploadFileInfo }): void {
  if (payload.file.status === "removed") {
    return;
  }
  const file = payload.file.file;
  // Remount clears the native file input so the same path can be chosen again.
  uploadKey.value += 1;
  if (!(file instanceof File) || !allowedAvatarTypes.has(file.type)) {
    cropOpen.value = false;
    cropFile.value = null;
    avatarWriteError.value = t("profile.cropInvalid");
    return;
  }
  avatarWriteError.value = null;
  cropError.value = null;
  cropFile.value = file;
  cropOpen.value = true;
}

function onCropShow(open: boolean): void {
  if (uploadAvatar.isPending.value) {
    return;
  }
  cropOpen.value = open;
  if (!open) {
    cropFile.value = null;
    cropError.value = null;
  }
}

function onCropConfirm(file: File): void {
  cropError.value = null;
  uploadAvatar.mutate(file);
}
</script>

<template>
  <NFlex vertical :size="16">
    <PageTitle :title="t('profile.title')" :description="t('profile.description')" />

    <NGrid class="profile-benches" cols="1 m:2" responsive="screen" :x-gap="16" :y-gap="16">
      <NGi>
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
                  :key="uploadKey"
                  :accept="avatarAccept"
                  :show-file-list="false"
                  :default-upload="false"
                  directory-dnd
                  @change="onAvatarChange"
                >
                  <NButton :disabled="cropOpen || uploadAvatar.isPending.value">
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
            <AvatarCropDialog
              :show="cropOpen"
              :file="cropFile"
              :pending="uploadAvatar.isPending.value"
              :error="cropError"
              @update:show="onCropShow"
              @confirm="onCropConfirm"
            />

            <NFlex align="center" :size="8" :wrap="true">
              <NTag size="small">{{ roleLabel }}</NTag>
              <NTag v-if="memberSinceLabel" size="small">{{ memberSinceLabel }}</NTag>
              <NTag v-if="emailUnverified" size="small" type="warning">
                {{ t("profile.emailUnverified") }}
              </NTag>
            </NFlex>

            <NFormItem :label="t('common.email')">
              <NInput :value="user?.email ?? ''" placeholder="" disabled />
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
      </NGi>

      <NGi>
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
                placeholder=""
                :input-props="{ autocomplete: 'current-password' }"
              />
            </NFormItem>
            <NFormItem path="newPassword" :label="t('profile.newPassword')">
              <NInput
                v-model:value="passwordModel.newPassword"
                type="password"
                show-password-on="click"
                placeholder=""
                :input-props="{
                  autocomplete: 'new-password',
                  'aria-describedby': 'profile-password-rules',
                }"
              />
            </NFormItem>
            <PasswordRules
              id="profile-password-rules"
              class="profile-password-rules"
              :password="passwordModel.newPassword"
              :rules="passwordPolicy"
              :history-rejected="passwordHistoryRejected"
            />
            <NFormItem path="confirmPassword" :label="t('profile.confirmPassword')">
              <NInput
                v-model:value="passwordModel.confirmPassword"
                type="password"
                show-password-on="click"
                placeholder=""
                :input-props="{ autocomplete: 'new-password' }"
              />
            </NFormItem>
            <NText v-if="passwordWriteError" type="error">{{ passwordWriteError }}</NText>
            <NButton attr-type="submit" type="primary" :loading="changePassword.isPending.value">
              {{ t("profile.changePassword") }}
            </NButton>
          </NForm>
        </NCard>
      </NGi>
    </NGrid>
  </NFlex>
</template>

<style scoped>
.profile-password-rules {
  margin-bottom: 18px;
}

.profile-benches {
  align-items: start;
}
</style>
