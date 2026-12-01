<script setup lang="ts">
import PageTitle from "@/components/page-title/PageTitle.vue";

defineProps<{
  title: string;
  description?: string;
}>();
</script>

<template>
  <PageTitle class="entry-heading" :title="title" :description="description" />
</template>

<style scoped>
.entry-heading {
  margin-bottom: 28px;
  text-wrap: balance;
  overflow-wrap: anywhere;
}
</style>
