<script setup lang="ts">
defineProps<{ title: string }>();
</script>

<template>
  <div class="sidebar-view">
    <div class="sidebar-view-header">
      <h2 class="sidebar-view-title">{{ title }}</h2>
      <slot name="actions" />
    </div>
    <div class="sidebar-view-body">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.sidebar-view {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.sidebar-view-header {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 6px;
  min-height: var(--dir-action-size, 24px);
  padding: 6px 11px 2px 16px;
}

.sidebar-view-title {
  flex: 1;
  min-width: 0;
  margin: 0;
  overflow: hidden;
  color: var(--text-color-2);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sidebar-view-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--text-color-2) 24%, transparent) transparent;
}
</style>
