<script setup lang="ts">
defineProps<{ count: number }>();
</script>

<template>
  <span v-if="count > 0" class="directory-unread">{{ count > 99 ? "99+" : count }}</span>
</template>
