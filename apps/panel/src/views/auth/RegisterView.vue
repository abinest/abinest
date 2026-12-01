<script setup lang="ts">
import { registerSchema } from "@abinest/contracts";
import { type FormInst, NButton, NForm, NFormItem, NInput, NText, useMessage } from "naive-ui";
import { computed, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { z } from "zod";

import PageTitle from "@/components/page-title/PageTitle.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { usePublicSettings } from "@/composables/usePublicSettings";
import { useZodFieldRule } from "@/composables/useZodForm";
import { joinTokenFromRedirect } from "@/lib/join-url";
import { safeRedirect } from "@/lib/safe-redirect";
import { useAuthStore } from "@/stores/auth.store";

const optionalNameSchema = z.string().trim().max(120);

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
  name: "",
});

const loginTo = computed(() =>
  typeof route.query.redirect === "string"
    ? { name: "login" as const, query: { redirect: route.query.redirect } }
    : { name: "login" as const },
);

const joinToken = computed(() => joinTokenFromRedirect(route.query.redirect));

const unavailable = computed(() => {
  if (joinToken.value !== null) {
    return null;
  }
  if (access.value.registration === "closed") {
    return { title: t("auth.registrationClosedTitle"), body: t("auth.registrationClosedBody") };
  }
  if (access.value.registration === "invitation") {
    return { title: t("auth.invitationNeededTitle"), body: t("auth.invitationNeededBody") };
  }
  return null;
});

const rules = {
  email: useZodFieldRule(registerSchema.shape.email, "email"),
  password: useZodFieldRule(registerSchema.shape.password, "password"),
  name: useZodFieldRule(optionalNameSchema, "name"),
};

async function onSubmit(): Promise<void> {
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }

  const parsed = registerSchema.safeParse({
    email: model.email,
    password: model.password,
    name: model.name.trim() || undefined,
    joinToken: joinToken.value ?? undefined,
  });
  if (!parsed.success) {
    return;
  }

  writeError.value = null;
  submitting.value = true;
  try {
    await auth.register(parsed.data);
    message.success(t("auth.signedUp"));
    await router.replace(safeRedirect(route.query.redirect));
  } catch (error) {
    writeError.value = messageFor(error);
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <template v-if="unavailable">
    <PageTitle :title="unavailable.title" :description="unavailable.body" />

    <NText depth="3" tag="p">
      {{ t("auth.hasAccount") }}
      <RouterLink :to="loginTo">{{ t("common.signIn") }}</RouterLink>
    </NText>
  </template>

  <NForm v-else ref="formRef" :model="model" :rules="rules" @submit.prevent="onSubmit">
    <PageTitle :title="t('auth.registerTitle')" :description="t('auth.registerSubtitle')" />

    <NFormItem path="email" :label="t('common.email')">
      <NInput
        v-model:value="model.email"
        placeholder=""
        :input-props="{ autocomplete: 'email', type: 'email' }"
      />
    </NFormItem>

    <NFormItem path="password" :label="t('common.password')">
      <NInput
        v-model:value="model.password"
        placeholder=""
        type="password"
        show-password-on="click"
        :input-props="{ autocomplete: 'new-password' }"
      />
    </NFormItem>

    <NFormItem path="name" :label="`${t('common.name')} (${t('common.optional')})`">
      <NInput v-model:value="model.name" placeholder="" :input-props="{ autocomplete: 'name' }" />
    </NFormItem>

    <NText v-if="writeError" type="error">{{ writeError }}</NText>

    <NButton attr-type="submit" type="primary" block :loading="submitting">
      {{ t("common.signUp") }}
    </NButton>

    <NText depth="3" tag="p">
      {{ t("auth.hasAccount") }}
      <RouterLink :to="loginTo">{{ t("common.signIn") }}</RouterLink>
    </NText>
  </NForm>
</template>
