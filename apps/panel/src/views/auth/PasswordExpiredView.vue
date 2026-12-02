<script setup lang="ts">
import { changePasswordSchema, evaluatePasswordPolicy } from "@abinest/contracts";
import { type FormInst, NAlert, NButton, NForm, NFormItem, NInput, useMessage } from "naive-ui";
import { reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import { authApi } from "@/api/auth.api";
import PasswordRules from "@/components/auth/PasswordRules.vue";
import EntryHeading from "@/components/layout/entry/EntryHeading.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { usePublicSettings } from "@/composables/usePublicSettings";
import { useZodFieldRule } from "@/composables/useZodForm";
import { passwordViolationsOf } from "@/lib/password-violations";
import { safeRedirect } from "@/lib/safe-redirect";
import { useAuthStore } from "@/stores/auth.store";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const message = useMessage();
const { messageFor } = useErrorMessage();
const { passwordPolicy } = usePublicSettings();

const formRef = ref<FormInst | null>(null);
const submitting = ref(false);
const writeError = ref<string | null>(null);
const historyRejected = ref(false);
const model = reactive({ currentPassword: "", newPassword: "", confirmPassword: "" });

const rules = {
  currentPassword: useZodFieldRule(changePasswordSchema.shape.currentPassword, "password"),
  newPassword: useZodFieldRule(
    changePasswordSchema.shape.newPassword.refine(
      (value) => evaluatePasswordPolicy(passwordPolicy.value, value).length === 0,
    ),
    "password",
  ),
  confirmPassword: {
    trigger: ["blur", "input"],
    validator(_rule: unknown, value: string) {
      return value === model.newPassword ? true : new Error(t("profile.passwordMismatch"));
    },
  },
};

async function onSubmit(): Promise<void> {
  if (submitting.value) {
    return;
  }
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }

  writeError.value = null;
  historyRejected.value = false;
  submitting.value = true;
  try {
    await authApi.changePassword({
      currentPassword: model.currentPassword,
      newPassword: model.newPassword,
    });
    await auth.fetchMe();
    message.success(t("profile.passwordChanged"));
    await router.replace(safeRedirect(route.query.redirect));
  } catch (error) {
    writeError.value = messageFor(error);
    historyRejected.value = passwordViolationsOf(error).includes("history");
  } finally {
    submitting.value = false;
  }
}

async function onSignOut(): Promise<void> {
  await auth.logout();
  await router.replace({ name: "login" });
}
</script>

<template>
  <EntryHeading
    :title="t('passwordPolicy.expiredTitle')"
    :description="t('passwordPolicy.expiredDescription')"
  />

  <NForm
    ref="formRef"
    :model="model"
    :rules="rules"
    size="large"
    novalidate
    @submit.prevent="onSubmit"
  >
    <NFormItem path="currentPassword" :label="t('profile.currentPassword')">
      <NInput
        v-model:value="model.currentPassword"
        placeholder=""
        type="password"
        show-password-on="click"
        autofocus
        :input-props="{ autocomplete: 'current-password' }"
      />
    </NFormItem>

    <NFormItem path="newPassword" :label="t('profile.newPassword')">
      <NInput
        v-model:value="model.newPassword"
        placeholder=""
        type="password"
        show-password-on="click"
        :input-props="{
          autocomplete: 'new-password',
          'aria-describedby': 'expired-password-rules',
        }"
      />
    </NFormItem>

    <PasswordRules
      id="expired-password-rules"
      class="expired-rules"
      :password="model.newPassword"
      :rules="passwordPolicy"
      :history-rejected="historyRejected"
    />

    <NFormItem path="confirmPassword" :label="t('profile.confirmPassword')">
      <NInput
        v-model:value="model.confirmPassword"
        placeholder=""
        type="password"
        show-password-on="click"
        :input-props="{ autocomplete: 'new-password' }"
      />
    </NFormItem>

    <NAlert v-if="writeError" class="expired-error" type="error" role="alert">
      {{ writeError }}
    </NAlert>

    <NButton attr-type="submit" type="primary" size="large" block :loading="submitting">
      {{ t("profile.changePassword") }}
    </NButton>
  </NForm>

  <NButton class="expired-sign-out" quaternary block @click="onSignOut">
    {{ t("common.signOut") }}
  </NButton>
</template>

<style scoped>
.expired-rules {
  margin-bottom: 18px;
}

.expired-error {
  margin-bottom: 16px;
}

.expired-sign-out {
  margin-top: 12px;
}
</style>
