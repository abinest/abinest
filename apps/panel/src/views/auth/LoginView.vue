<script setup lang="ts">
import { loginSchema } from "@app/contracts";
import { type FormInst, NButton, NForm, NFormItem, NInput, NText } from "naive-ui";
import { reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import PageTitle from "@/components/page-title/PageTitle.vue";
import { useErrorToast } from "@/composables/useErrorToast";
import { useZodFieldRule } from "@/composables/useZodForm";
import { useAuthStore } from "@/stores/auth.store";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const { show: showError } = useErrorToast();

const formRef = ref<FormInst | null>(null);
const submitting = ref(false);
const model = reactive({
  email: "",
  password: "",
});

const rules = {
  email: useZodFieldRule(loginSchema.shape.email, "email"),
  password: useZodFieldRule(loginSchema.shape.password, "password"),
};

async function onSubmit(): Promise<void> {
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }

  const parsed = loginSchema.safeParse(model);
  if (!parsed.success) {
    return;
  }

  submitting.value = true;
  try {
    await auth.login(parsed.data);
    const redirect = typeof route.query.redirect === "string" ? route.query.redirect : "/";
    await router.replace(redirect);
  } catch (error) {
    showError(error);
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <NForm ref="formRef" :model="model" :rules="rules" @submit.prevent="onSubmit">
    <PageTitle :title="t('auth.loginTitle')" :description="t('auth.loginSubtitle')" />

    <NFormItem path="email" :label="t('common.email')">
      <NInput
        v-model:value="model.email"
        placeholder=""
        type="text"
        :input-props="{ autocomplete: 'email', type: 'email' }"
      />
    </NFormItem>

    <NFormItem path="password" :label="t('common.password')">
      <NInput
        v-model:value="model.password"
        placeholder=""
        type="password"
        show-password-on="click"
        :input-props="{ autocomplete: 'current-password' }"
      />
    </NFormItem>

    <NButton attr-type="submit" type="primary" block :loading="submitting">
      {{ t("common.signIn") }}
    </NButton>

    <NText depth="3" tag="p">
      {{ t("auth.noAccount") }}
      <RouterLink :to="{ name: 'register' }">{{ t("common.signUp") }}</RouterLink>
    </NText>
  </NForm>
</template>
