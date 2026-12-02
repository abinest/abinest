<script setup lang="ts">
import { confirmPasswordResetSchema, evaluatePasswordPolicy } from "@abinest/contracts";
import { type FormInst, NAlert, NButton, NForm, NFormItem, NInput, useMessage } from "naive-ui";
import { reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import { authApi } from "@/api/auth.api";
import PasswordRules from "@/components/auth/PasswordRules.vue";
import EntryHeading from "@/components/layout/entry/EntryHeading.vue";
import EntrySwitch from "@/components/layout/entry/EntrySwitch.vue";
import { useEntryFieldRules } from "@/composables/useEntryFieldRules";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { usePublicSettings } from "@/composables/usePublicSettings";
import { passwordViolationsOf } from "@/lib/password-violations";
import { normalizeError } from "@/lib/problem-detail";

interface ResetNavigationState {
  email?: string;
  requested?: boolean;
}

const { t } = useI18n();
const router = useRouter();
const message = useMessage();
const { messageFor } = useErrorMessage();
const { passwordPolicy, passwordResetEnabled } = usePublicSettings();

// Set by the forgot-password screen so the visitor does not type the address twice.
const navigationState = (window.history.state ?? {}) as ResetNavigationState;

const formRef = ref<FormInst | null>(null);
const submitting = ref(false);
const writeError = ref<string | null>(null);
const historyRejected = ref(false);
const model = reactive({
  email: navigationState.email ?? "",
  code: "",
  newPassword: "",
  confirmPassword: "",
});

const { submitted, rule } = useEntryFieldRules();
const rules = {
  email: rule(confirmPasswordResetSchema.shape.email, "email"),
  code: rule(confirmPasswordResetSchema.shape.code, "code"),
  newPassword: rule(
    confirmPasswordResetSchema.shape.newPassword.refine(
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
  submitted.value = true;
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }

  const parsed = confirmPasswordResetSchema.safeParse({
    email: model.email,
    code: model.code,
    newPassword: model.newPassword,
  });
  if (!parsed.success) {
    return;
  }

  writeError.value = null;
  historyRejected.value = false;
  submitting.value = true;
  try {
    await authApi.ensureCsrf();
    await authApi.confirmPasswordReset(parsed.data);
    message.success(t("passwordReset.done"));
    await router.replace({ name: "login" });
  } catch (error) {
    writeError.value = messageFor(error);
    historyRejected.value = passwordViolationsOf(error).includes("history");
    if (normalizeError(error).code === "EMAIL_CODE_INVALID") {
      model.newPassword = "";
      model.confirmPassword = "";
    }
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <template v-if="passwordResetEnabled === false">
    <EntryHeading
      :title="t('passwordReset.unavailableTitle')"
      :description="t('passwordReset.unavailableBody')"
    />
  </template>

  <template v-else>
    <EntryHeading
      :title="t('passwordReset.resetTitle')"
      :description="t('passwordReset.resetSubtitle')"
    />

    <NAlert v-if="navigationState.requested" class="reset-notice" type="info">
      {{ t("passwordReset.requested") }}
    </NAlert>

    <NForm
      ref="formRef"
      :model="model"
      :rules="rules"
      size="large"
      novalidate
      @submit.prevent="onSubmit"
    >
      <NFormItem path="email" :label="t('common.email')">
        <NInput
          v-model:value="model.email"
          placeholder=""
          :input-props="{ autocomplete: 'email', type: 'email' }"
        />
      </NFormItem>

      <NFormItem path="code" :label="t('verification.code')">
        <NInput
          v-model:value="model.code"
          placeholder=""
          :maxlength="6"
          :input-props="{
            autocomplete: 'one-time-code',
            inputmode: 'numeric',
            pattern: '[0-9]*',
          }"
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
            'aria-describedby': 'reset-password-rules',
          }"
        />
      </NFormItem>

      <PasswordRules
        id="reset-password-rules"
        class="reset-rules"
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

      <NAlert v-if="writeError" class="reset-error" type="error" role="alert">
        {{ writeError }}
      </NAlert>

      <NButton attr-type="submit" type="primary" size="large" block :loading="submitting">
        {{ t("passwordReset.submit") }}
      </NButton>
    </NForm>
  </template>

  <EntrySwitch
    :prompt="t('passwordReset.noCodePrompt')"
    :action="t('passwordReset.askAgain')"
    :to="{ name: 'forgot-password' }"
  />
</template>

<style scoped>
.reset-notice {
  margin-bottom: 16px;
}

.reset-rules {
  margin-bottom: 18px;
}

.reset-error {
  margin-bottom: 16px;
}
</style>
