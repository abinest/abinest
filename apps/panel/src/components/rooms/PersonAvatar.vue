<script setup lang="ts">
import { NAvatar } from "naive-ui";
import { computed, ref, watch } from "vue";

import { usersApi } from "@/api/users.api";

const props = withDefaults(
  defineProps<{
    person: {
      id?: string;
      name: string | null;
      email: string;
      avatarUpdatedAt?: string | Date | null;
    };
    size?: number;
  }>(),
  { size: 32 },
);

const imageFailed = ref(false);

const initials = computed(() => {
  const name = props.person.name?.trim() ?? "";
  const source = name.length > 0 ? name : props.person.email;
  const parts = source.split(/[\s@.]+/).filter((part) => part.length > 0);
  const first = parts[0]?.charAt(0) ?? "";
  const second = parts[1]?.charAt(0) ?? parts[0]?.charAt(1) ?? "";
  return `${first}${second}`.toUpperCase();
});

const avatarSrc = computed(() => {
  const id = props.person.id;
  const stamp = props.person.avatarUpdatedAt;
  if (!id || stamp == null || imageFailed.value) {
    return undefined;
  }
  // Prefer the larger asset when the rendered face is header-sized.
  const size = props.size >= 36 ? "sm" : "thumb";
  return usersApi.avatarUrl(id, size, stamp);
});

watch(
  () => [props.person.id, props.person.avatarUpdatedAt] as const,
  () => {
    imageFailed.value = false;
  },
);

function onError(): void {
  imageFailed.value = true;
}
</script>

<template>
  <!-- Default slot with children suppresses `src` in Naive Avatar; use #fallback. -->
  <NAvatar
    class="person-avatar"
    round
    :size="size"
    :src="avatarSrc"
    object-fit="cover"
    aria-hidden="true"
    @error="onError"
  >
    <template v-if="!avatarSrc">{{ initials }}</template>
    <template #fallback>{{ initials }}</template>
  </NAvatar>
</template>

<style scoped>
.person-avatar {
  flex-shrink: 0;
}
</style>
