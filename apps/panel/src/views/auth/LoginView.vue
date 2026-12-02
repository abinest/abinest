<script setup lang="ts">
import { loginSchema } from "@abinest/contracts";
import {
  type FormInst,
  NA,
  NAlert,
  NButton,
  NForm,
  NFormItem,
  NInput,
  NText,
  useMessage,
} from "naive-ui";
import { computed, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import EntryHeading from "@/components/layout/entry/EntryHeading.vue";
import EntrySwitch from "@/components/layout/entry/EntrySwitch.vue";
import { useEntryFieldRules } from "@/composables/useEntryFieldRules";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { usePublicSettings } from "@/composables/usePublicSettings";
import { joinTokenFromRedirect } from "@/lib/join-url";
import { safeRedirect } from "@/lib/safe-redirect";
import { useAuthStore } from "@/stores/auth.store";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const message = useMessage();
const { messageFor } = useErrorMessage();
const { access, passwordResetEnabled } = usePublicSettings();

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

const { submitted, rule } = useEntryFieldRules();
const rules = {
  email: rule(loginSchema.shape.email, "email"),
  password: rule(loginSchema.shape.password, "currentPassword"),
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
  <EntryHeading :title="t('auth.loginTitle')" :description="t('auth.loginSubtitle')" />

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
      <NInput
        v-model:value="model.password"
        placeholder=""
        type="password"
        show-password-on="click"
        :input-props="{ autocomplete: 'current-password' }"
      />
    </NFormItem>

    <NAlert v-if="writeError" class="entry-error" type="error" role="alert">
      {{ writeError }}
    </NAlert>

    <NButton attr-type="submit" type="primary" size="large" block :loading="submitting">
      {{ t("common.signIn") }}
    </NButton>
  </NForm>

  <NText v-if="passwordResetEnabled === true" class="login-forgot" tag="p">
    <RouterLink v-slot="{ href, navigate }" :to="{ name: 'forgot-password' }" custom>
      <NA :href="href" @click="navigate">{{ t("passwordReset.forgotLink") }}</NA>
    </RouterLink>
  </NText>

  <EntrySwitch
    v-if="canSignUp"
    :prompt="t('auth.noAccount')"
    :action="t('common.signUp')"
    :to="registerTo"
  />
</template>

<style scoped>
.entry-error {
  margin-bottom: 16px;
}

.login-forgot {
  margin: 16px 0 0;
  text-align: center;
}
</style>
