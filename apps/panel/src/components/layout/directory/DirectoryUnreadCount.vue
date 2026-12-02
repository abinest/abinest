<script setup lang="ts">
defineProps<{ count: number }>();
</script>

<template>
  <span v-if="count > 0" class="directory-unread">{{ count > 99 ? "99+" : count }}</span>
</template>

<style scoped>
.directory-unread {
  flex-shrink: 0;
  box-sizing: border-box;
  min-width: 18px;
  margin-inline-start: auto;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--primary-color-pressed);
  color: var(--base-color);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 18px;
  text-align: center;
}
</style>
