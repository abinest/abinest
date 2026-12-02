<script setup lang="ts">
import { NForm } from "naive-ui";

defineProps<{ saving: boolean }>();

const emit = defineEmits<{ save: [] }>();

defineSlots<{ default(): unknown }>();
</script>

<template>
  <NForm class="settings-form" :disabled="saving" @submit.prevent="emit('save')">
    <slot />
  </NForm>
</template>
