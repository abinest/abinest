<script setup lang="ts">
import { NAvatar } from "naive-ui";
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    person: { name: string | null; email: string };
    size?: number;
  }>(),
  { size: 32 },
);

const initials = computed(() => {
  const name = props.person.name?.trim() ?? "";
  const source = name.length > 0 ? name : props.person.email;
  const parts = source.split(/[\s@.]+/).filter((part) => part.length > 0);
  const first = parts[0]?.charAt(0) ?? "";
  const second = parts[1]?.charAt(0) ?? parts[0]?.charAt(1) ?? "";
  return `${first}${second}`.toUpperCase();
});
</script>

<template>
  <NAvatar class="person-avatar" round :size="size" aria-hidden="true">{{ initials }}</NAvatar>
</template>

<style scoped>
.person-avatar {
  flex-shrink: 0;
}
</style>
