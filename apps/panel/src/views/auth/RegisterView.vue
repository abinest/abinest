<script setup lang="ts">
import { registerSchema } from "@app/contracts";
import { Loader2Icon } from "@lucide/vue";
import { toTypedSchema } from "@vee-validate/zod";
import { useForm } from "vee-validate";
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import Button from "@/components/ui/button/Button.vue";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { useErrorToast } from "@/composables/useErrorToast";
import { useAuthStore } from "@/stores/auth.store";

const { t } = useI18n();
const router = useRouter();
const auth = useAuthStore();
const { show: showError } = useErrorToast();

const submitting = ref(false);

const { defineField, handleSubmit, errors } = useForm({
  validationSchema: toTypedSchema(registerSchema),
  initialValues: {
    email: "",
    password: "",
    name: undefined,
  },
});

const [email, emailAttrs] = defineField("email");
const [password, passwordAttrs] = defineField("password");
const [name, nameAttrs] = defineField("name");

const onSubmit = handleSubmit(async (values) => {
  submitting.value = true;
  try {
    await auth.register({
      email: values.email,
      password: values.password,
      // Empty optional fields must become undefined for Zod `.optional()`.
      name: values.name?.trim() ?? undefined,
    });
    await router.replace({ name: "dashboard" });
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
      <h1 class="text-2xl font-semibold tracking-tight">{{ t("auth.registerTitle") }}</h1>
      <p class="text-muted-foreground text-sm">
        {{ t("auth.registerSubtitle") }}
      </p>
    </div>

    <form class="space-y-4" @submit="onSubmit">
      <div class="flex flex-col gap-1.5">
        <label for="register-email">{{ t("common.email") }}</label>
        <Input
          id="register-email"
          v-model="email"
          v-bind="emailAttrs"
          type="email"
          autocomplete="email"
          :aria-invalid="Boolean(errors.email) || undefined"
        />
        <p v-if="errors.email" class="text-destructive text-sm">{{ errors.email }}</p>
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="register-password">{{ t("common.password") }}</label>
        <PasswordInput
          id="register-password"
          v-model="password"
          v-bind="passwordAttrs"
          autocomplete="new-password"
          :aria-invalid="Boolean(errors.password) || undefined"
        />
        <p v-if="errors.password" class="text-destructive text-sm">{{ errors.password }}</p>
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="register-name">
          {{ t("common.name") }}
          <span class="text-muted-foreground font-normal">({{ t("common.optional") }})</span>
        </label>
        <Input
          id="register-name"
          v-model="name"
          v-bind="nameAttrs"
          autocomplete="name"
          :aria-invalid="Boolean(errors.name) || undefined"
        />
        <p v-if="errors.name" class="text-destructive text-sm">{{ errors.name }}</p>
      </div>

      <Button type="submit" class="w-full" :disabled="submitting">
        <Loader2Icon v-if="submitting" class="animate-spin" />
        {{ t("common.signUp") }}
      </Button>
    </form>

    <p class="text-muted-foreground text-center text-sm">
      {{ t("auth.hasAccount") }}
      <RouterLink
        :to="{ name: 'login' }"
        class="text-foreground font-medium underline-offset-2 hover:underline"
      >
        {{ t("common.signIn") }}
      </RouterLink>
    </p>
  </div>
</template>
