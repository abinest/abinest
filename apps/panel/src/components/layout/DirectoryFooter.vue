<script setup lang="ts">
import NotificationBell from "@/components/layout/NotificationBell.vue";
import UserMenu from "@/components/layout/UserMenu.vue";

const emit = defineEmits<{ navigate: [] }>();
</script>

<template>
  <div class="directory-footer">
    <div class="directory-footer-menu">
      <UserMenu @navigate="emit('navigate')" />
    </div>
    <NotificationBell />
  </div>
</template>

<style scoped>
.directory-footer {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 8px 12px;
  border-top: 1px solid var(--n-border-color);
}

.directory-footer-menu {
  flex: 1;
  min-width: 0;
}

.directory-footer-menu :deep(.user-menu-trigger) {
  width: 100%;
}
</style>
