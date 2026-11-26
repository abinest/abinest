<script setup lang="ts">
import { type SystemSettings } from "@abinest/contracts";

import AppNameSettings from "@/components/settings/AppNameSettings.vue";
import SessionSettings from "@/components/settings/SessionSettings.vue";
import UpdateCheckSettings from "@/components/settings/UpdateCheckSettings.vue";

defineProps<{ settings: SystemSettings }>();
</script>

<template>
  <div class="settings-sections">
    <AppNameSettings :settings="settings" />
    <SessionSettings :settings="settings" />
    <UpdateCheckSettings :settings="settings" />
  </div>
</template>
