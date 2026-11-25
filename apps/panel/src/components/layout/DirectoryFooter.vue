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
    <div class="directory-footer-notifications">
      <NotificationBell />
    </div>
  </div>
</template>

<style scoped>
.directory-footer {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
  padding: 10px 8px;
  border-top: 1px solid var(--n-border-color);
}

.directory-footer-menu {
  flex: 1 1 0;
  min-width: 0;
}

.directory-footer-notifications {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  padding-inline-start: 6px;
  border-inline-start: 1px solid var(--n-border-color);
}

.directory-footer-menu :deep(.user-menu-trigger) {
  width: 100%;
}
</style>
