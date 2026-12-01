<script setup lang="ts">
import { NA, NText } from "naive-ui";
import { type RouteLocationRaw } from "vue-router";

defineProps<{
  prompt: string;
  action: string;
  to: RouteLocationRaw;
}>();
</script>

<template>
  <NText class="entry-switch" depth="3" tag="p">
    {{ prompt }}
    <RouterLink v-slot="{ href, navigate }" :to="to" custom>
      <NA :href="href" @click="navigate">{{ action }}</NA>
    </RouterLink>
  </NText>
</template>

<style scoped>
.entry-switch {
  margin: 24px 0 0;
  text-align: center;
}
</style>
