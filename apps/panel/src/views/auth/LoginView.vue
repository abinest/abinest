<script setup lang="ts">
import { loginSchema } from "@abinest/contracts";
import { type FormInst, NButton, NForm, NFormItem, NInput, NText, useMessage } from "naive-ui";
import { computed, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import PageTitle from "@/components/page-title/PageTitle.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { usePublicSettings } from "@/composables/usePublicSettings";
import { useZodFieldRule } from "@/composables/useZodForm";
import { joinTokenFromRedirect } from "@/lib/join-url";
import { safeRedirect } from "@/lib/safe-redirect";
import { useAuthStore } from "@/stores/auth.store";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const message = useMessage();
const { messageFor } = useErrorMessage();
const { access } = usePublicSettings();

const formRef = ref<FormInst | null>(null);
const submitting = ref(false);
const writeError = ref<string | null>(null);
const model = reactive({
  email: "",
  password: "",
});

const registerTo = computed(() =>
  typeof route.query.redirect === "string"
    ? { name: "register" as const, query: { redirect: route.query.redirect } }
    : { name: "register" as const },
);

const canSignUp = computed(
  () =>
    access.value.registration === "open" ||
    (access.value.registration === "invitation" &&
      joinTokenFromRedirect(route.query.redirect) !== null),
);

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

  writeError.value = null;
  submitting.value = true;
  try {
    await auth.login(parsed.data);
    message.success(t("auth.signedIn"));
    await router.replace(safeRedirect(route.query.redirect));
  } catch (error) {
    writeError.value = messageFor(error);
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

    <NText v-if="writeError" type="error">{{ writeError }}</NText>

    <NButton attr-type="submit" type="primary" block :loading="submitting">
      {{ t("common.signIn") }}
    </NButton>

    <NText v-if="canSignUp" depth="3" tag="p">
      {{ t("auth.noAccount") }}
      <RouterLink :to="registerTo">{{ t("common.signUp") }}</RouterLink>
    </NText>
  </NForm>
</template>
