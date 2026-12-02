<script setup lang="ts">
import { evaluatePasswordPolicy, registerSchema } from "@abinest/contracts";
import {
  type FormInst,
  NAlert,
  NButton,
  NFlex,
  NForm,
  NFormItem,
  NInput,
  NText,
  useMessage,
} from "naive-ui";
import { computed, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { z } from "zod";

import PasswordRules from "@/components/auth/PasswordRules.vue";
import EntryHeading from "@/components/layout/entry/EntryHeading.vue";
import EntrySwitch from "@/components/layout/entry/EntrySwitch.vue";
import { useEntryFieldRules } from "@/composables/useEntryFieldRules";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { usePublicSettings } from "@/composables/usePublicSettings";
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
const { access, passwordPolicy } = usePublicSettings();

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

const { submitted, rule } = useEntryFieldRules();
const rules = {
  email: rule(registerSchema.shape.email, "email"),
  password: rule(
    registerSchema.shape.password.refine(
      (value) => evaluatePasswordPolicy(passwordPolicy.value, value).length === 0,
    ),
    "password",
  ),
  name: rule(optionalNameSchema, "name"),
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

  const parsed = registerSchema.safeParse({
    email: model.email,
    password: model.password,
    name: model.name.trim() || undefined,
    joinToken: joinToken.value ?? undefined,
  });
  if (!parsed.success || evaluatePasswordPolicy(passwordPolicy.value, model.password).length > 0) {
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
    <EntryHeading :title="unavailable.title" :description="unavailable.body" />

    <RouterLink v-slot="{ href, navigate }" :to="loginTo" custom>
      <NButton tag="a" :href="href" type="primary" size="large" block @click="navigate">
        {{ t("common.signIn") }}
      </NButton>
    </RouterLink>
    <NText class="entry-note" depth="3" tag="p">{{ t("auth.hasAccount") }}</NText>
  </template>

  <template v-else>
    <EntryHeading :title="t('auth.registerTitle')" :description="t('auth.registerSubtitle')" />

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

      <NFormItem path="password" :label="t('common.password')">
        <NFlex class="entry-hinted" vertical :size="4">
          <NInput
            v-model:value="model.password"
            placeholder=""
            type="password"
            show-password-on="click"
            :input-props="{ autocomplete: 'new-password', 'aria-describedby': 'password-rules' }"
          />
          <PasswordRules id="password-rules" :password="model.password" :rules="passwordPolicy" />
        </NFlex>
      </NFormItem>

      <NFormItem path="name" :label="`${t('common.name')} (${t('common.optional')})`">
        <NInput v-model:value="model.name" placeholder="" :input-props="{ autocomplete: 'name' }" />
      </NFormItem>

      <NAlert v-if="writeError" class="entry-error" type="error" role="alert">
        {{ writeError }}
      </NAlert>

      <NButton attr-type="submit" type="primary" size="large" block :loading="submitting">
        {{ t("common.signUp") }}
      </NButton>
    </NForm>

    <EntrySwitch :prompt="t('auth.hasAccount')" :action="t('common.signIn')" :to="loginTo" />
  </template>
</template>

<style scoped>
.entry-error {
  margin-bottom: 16px;
}

.entry-hinted {
  width: 100%;
}

.entry-note {
  margin: 24px 0 0;
  text-align: center;
}
</style>
