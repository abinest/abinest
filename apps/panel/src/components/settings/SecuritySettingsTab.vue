<script setup lang="ts">
import { type SystemSettings } from "@abinest/contracts";

import EmailVerificationSettings from "@/components/settings/EmailVerificationSettings.vue";
import PasswordPolicySettings from "@/components/settings/PasswordPolicySettings.vue";
import SessionSettings from "@/components/settings/SessionSettings.vue";
import SignInProtectionSettings from "@/components/settings/SignInProtectionSettings.vue";

defineProps<{ settings: SystemSettings }>();
</script>

<template>
  <div class="settings-sections">
    <SessionSettings :settings="settings" />
    <EmailVerificationSettings :settings="settings" />
    <PasswordPolicySettings :settings="settings" />
    <SignInProtectionSettings :settings="settings" />
  </div>
</template>
