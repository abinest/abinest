<script setup lang="ts">
import { loginSchema } from "@app/contracts";
import { Loader2Icon } from "@lucide/vue";
import { toTypedSchema } from "@vee-validate/zod";
import { useForm } from "vee-validate";
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import Button from "@/components/ui/button/Button.vue";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { useErrorToast } from "@/composables/useErrorToast";
import { useAuthStore } from "@/stores/auth.store";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const { show: showError } = useErrorToast();

const submitting = ref(false);

const { defineField, handleSubmit, errors } = useForm({
  validationSchema: toTypedSchema(loginSchema),
  initialValues: {
    email: "",
    password: "",
  },
});

const [email, emailAttrs] = defineField("email");
const [password, passwordAttrs] = defineField("password");

const onSubmit = handleSubmit(async (values) => {
  submitting.value = true;
  try {
    await auth.login(values);
    const redirect = typeof route.query.redirect === "string" ? route.query.redirect : "/";
    await router.replace(redirect);
  } catch (error) {
    showError(error);
  } finally {
    submitting.value = false;
  }
});
</script>

<template>
  <div class="space-y-8">
    <div class="space-y-2 text-center">
      <h1 class="text-2xl font-semibold tracking-tight">{{ t("auth.loginTitle") }}</h1>
      <p class="text-muted-foreground text-sm">{{ t("auth.loginSubtitle") }}</p>
    </div>

    <form class="space-y-4" @submit="onSubmit">
      <div class="flex flex-col gap-1.5">
        <label for="login-email">{{ t("common.email") }}</label>
        <Input
          id="login-email"
          v-model="email"
          v-bind="emailAttrs"
          type="email"
          autocomplete="email"
          :aria-invalid="Boolean(errors.email) || undefined"
        />
        <p v-if="errors.email" class="text-destructive text-sm">{{ errors.email }}</p>
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="login-password">{{ t("common.password") }}</label>
        <PasswordInput
          id="login-password"
          v-model="password"
          v-bind="passwordAttrs"
          autocomplete="current-password"
          :aria-invalid="Boolean(errors.password) || undefined"
        />
        <p v-if="errors.password" class="text-destructive text-sm">{{ errors.password }}</p>
      </div>

      <Button type="submit" class="w-full" :disabled="submitting">
        <Loader2Icon v-if="submitting" class="animate-spin" />
        {{ t("common.signIn") }}
      </Button>
    </form>

    <p class="text-muted-foreground text-center text-sm">
      {{ t("auth.noAccount") }}
      <RouterLink
        :to="{ name: 'register' }"
        class="text-foreground font-medium underline-offset-2 hover:underline"
      >
        {{ t("common.signUp") }}
      </RouterLink>
    </p>
  </div>
</template>
