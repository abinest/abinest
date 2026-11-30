<script setup lang="ts">
import { type SystemSettings, type SystemSettingsRuntime } from "@abinest/contracts";

import AppNameSettings from "@/components/settings/AppNameSettings.vue";
import CallSettings from "@/components/settings/CallSettings.vue";
import DiagnosticsSettings from "@/components/settings/DiagnosticsSettings.vue";
import SessionSettings from "@/components/settings/SessionSettings.vue";
import UpdateCheckSettings from "@/components/settings/UpdateCheckSettings.vue";

defineProps<{ settings: SystemSettings; runtime: SystemSettingsRuntime }>();
</script>

<template>
  <div class="settings-sections">
    <AppNameSettings :settings="settings" />
    <SessionSettings :settings="settings" />
    <CallSettings :settings="settings" :configured="runtime.callsConfigured" />
    <UpdateCheckSettings :settings="settings" />
    <DiagnosticsSettings :settings="settings" />
  </div>
</template>
