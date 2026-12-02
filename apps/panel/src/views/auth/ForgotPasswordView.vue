<script setup lang="ts">
import { requestPasswordResetSchema } from "@abinest/contracts";
import { type FormInst, NAlert, NButton, NForm, NFormItem, NInput } from "naive-ui";
import { reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import { authApi } from "@/api/auth.api";
import EntryHeading from "@/components/layout/entry/EntryHeading.vue";
import EntrySwitch from "@/components/layout/entry/EntrySwitch.vue";
import { useEntryFieldRules } from "@/composables/useEntryFieldRules";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { usePublicSettings } from "@/composables/usePublicSettings";

const { t } = useI18n();
const router = useRouter();
const { messageFor } = useErrorMessage();
const { passwordResetEnabled } = usePublicSettings();

const formRef = ref<FormInst | null>(null);
const submitting = ref(false);
const writeError = ref<string | null>(null);
const model = reactive({ email: "" });

const { submitted, rule } = useEntryFieldRules();
const rules = { email: rule(requestPasswordResetSchema.shape.email, "email") };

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

  const parsed = requestPasswordResetSchema.safeParse(model);
  if (!parsed.success) {
    return;
  }

  writeError.value = null;
  submitting.value = true;
  try {
    await authApi.ensureCsrf();
    await authApi.requestPasswordReset(parsed.data);
    await router.push({
      name: "reset-password",
      state: { email: parsed.data.email, requested: true },
    });
  } catch (error) {
    writeError.value = messageFor(error);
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
      :title="t('passwordReset.forgotTitle')"
      :description="t('passwordReset.forgotSubtitle')"
    />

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
          autofocus
          :input-props="{ autocomplete: 'email', type: 'email' }"
        />
      </NFormItem>

      <NAlert v-if="writeError" class="forgot-error" type="error" role="alert">
        {{ writeError }}
      </NAlert>

      <NButton attr-type="submit" type="primary" size="large" block :loading="submitting">
        {{ t("passwordReset.sendCode") }}
      </NButton>
    </NForm>
  </template>

  <EntrySwitch
    :prompt="t('passwordReset.rememberedPrompt')"
    :action="t('common.signIn')"
    :to="{ name: 'login' }"
  />
</template>

<style scoped>
.forgot-error {
  margin-bottom: 16px;
}
</style>
