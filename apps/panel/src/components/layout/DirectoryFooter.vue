<script setup lang="ts">
import UserMenu from "@/components/layout/UserMenu.vue";

const emit = defineEmits<{ navigate: [] }>();
</script>

<template>
  <div class="directory-footer">
    <UserMenu @navigate="emit('navigate')" />
  </div>
</template>

<style scoped>
.directory-footer {
  flex-shrink: 0;
  min-width: 0;
  padding: 6px 8px;
  border-top: 1px solid var(--divider-color);
}
</style>
