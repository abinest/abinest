<script setup lang="ts">
withDefaults(defineProps<{ layout?: "even" | "wide-first" }>(), { layout: "even" });

defineSlots<{ default(): unknown }>();
</script>

<template>
  <div class="settings-field-row" :class="`settings-field-row--${layout}`">
    <slot />
  </div>
</template>

<style scoped>
.settings-field-row {
  display: grid;
  gap: 0 16px;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
}

.settings-field-row--wide-first {
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
}

/* Measured against the enclosing section, which is the query container. */
@container (max-width: 480px) {
  .settings-field-row--wide-first {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
