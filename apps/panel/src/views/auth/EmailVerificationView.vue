<script setup lang="ts">
import { confirmEmailVerificationSchema, EMAIL_CODE_LENGTH } from "@abinest/contracts";
import { type FormInst, NAlert, NButton, NForm, NFormItem, NInputOtp, useMessage } from "naive-ui";
import { computed, onMounted, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import { verificationApi } from "@/api/verification.api";
import EntryHeading from "@/components/layout/entry/EntryHeading.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useZodFieldRule } from "@/composables/useZodForm";
import { normalizeError } from "@/lib/problem-detail";
import { safeRedirect } from "@/lib/safe-redirect";
import { useAuthStore } from "@/stores/auth.store";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const message = useMessage();
const { messageFor } = useErrorMessage();

const formRef = ref<FormInst | null>(null);
const otp = ref<InstanceType<typeof NInputOtp> | null>(null);
const submitting = ref(false);
const resending = ref(false);
const writeError = ref<string | null>(null);
const model = reactive({ code: "" });

const digits = computed(() =>
  Array.from({ length: EMAIL_CODE_LENGTH }, (_unused, index) => model.code[index] ?? ""),
);

function setDigits(next: string[]): void {
  model.code = next.join("");
}

const isDigit = (char: string): boolean => /^\d$/.test(char);

const rules = {
  code: useZodFieldRule(confirmEmailVerificationSchema.shape.code, "code"),
};

async function leave(): Promise<void> {
  await router.replace(safeRedirect(route.query.redirect));
}

async function requestCode(announce: boolean): Promise<void> {
  resending.value = true;
  writeError.value = null;
  try {
    await verificationApi.resendEmail();
    if (announce) {
      message.success(t("verification.codeSent"));
    }
  } catch (error) {
    const { code } = normalizeError(error);
    // A code was sent less than a minute ago and is still valid.
    if (code === "RATE_LIMITED") {
      return;
    }
    if (code === "EMAIL_VERIFICATION_NOT_REQUIRED") {
      await auth.fetchMe();
      await leave();
      return;
    }
    writeError.value = messageFor(error);
  } finally {
    resending.value = false;
  }
}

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
  submitting.value = true;
  try {
    auth.setUser(await verificationApi.confirmEmail({ code: model.code }));
    message.success(t("verification.verified"));
    await leave();
  } catch (error) {
    if (normalizeError(error).code === "EMAIL_VERIFICATION_NOT_REQUIRED") {
      await auth.fetchMe();
      await leave();
      return;
    }
    writeError.value = messageFor(error);
  } finally {
    submitting.value = false;
  }
}

async function onSignOut(): Promise<void> {
  await auth.logout();
  await router.replace({ name: "login" });
}

onMounted(() => {
  // NInputOtp offers no way to pass attributes to its boxes, and a phone needs the numeric keypad.
  otp.value?.$el.querySelectorAll("input").forEach((box: HTMLInputElement, index: number) => {
    box.setAttribute("inputmode", "numeric");
    box.setAttribute("autocomplete", index === 0 ? "one-time-code" : "off");
    box.setAttribute("aria-label", t("verification.digit", { n: index + 1 }));
  });
  if (!auth.takeCodeSentOnRegistration()) {
    void requestCode(false);
  }
});
</script>

<template>
  <EntryHeading
    :title="t('verification.title')"
    :description="t('verification.description', { email: auth.user?.email ?? '' })"
  />

  <NForm
    ref="formRef"
    :model="model"
    :rules="rules"
    size="large"
    novalidate
    @submit.prevent="onSubmit"
  >
    <NFormItem path="code" :label="t('verification.code')">
      <NInputOtp
        ref="otp"
        :value="digits"
        :length="EMAIL_CODE_LENGTH"
        size="large"
        block
        :allow-input="isDigit"
        @update:value="setDigits"
        @finish="onSubmit"
      />
    </NFormItem>

    <NAlert v-if="writeError" class="verification-error" type="error" role="alert">
      {{ writeError }}
    </NAlert>

    <NButton attr-type="submit" type="primary" size="large" block :loading="submitting">
      {{ t("verification.confirm") }}
    </NButton>
  </NForm>

  <NButton
    class="verification-resend"
    secondary
    block
    :loading="resending"
    @click="requestCode(true)"
  >
    {{ t("verification.resend") }}
  </NButton>
  <NButton class="verification-sign-out" quaternary block @click="onSignOut">
    {{ t("common.signOut") }}
  </NButton>
</template>

<style scoped>
.verification-error {
  margin-bottom: 16px;
}

.verification-resend {
  margin-top: 12px;
}

.verification-sign-out {
  margin-top: 8px;
}
</style>
