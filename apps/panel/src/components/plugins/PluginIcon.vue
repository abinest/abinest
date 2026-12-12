<script setup lang="ts">
import { NAvatar } from "naive-ui";
import { computed, ref } from "vue";

import { avatarLetter } from "@/lib/plugin-listing";

const props = withDefaults(
  defineProps<{
    iconUrl: string | null;
    title: string;
    size?: number;
  }>(),
  { size: 36 },
);

// Keyed by URL so a new icon (after an update) gets another try.
const failedUrl = ref<string | null>(null);

const src = computed(() =>
  props.iconUrl !== null && props.iconUrl !== failedUrl.value ? props.iconUrl : undefined,
);
const initial = computed(() => avatarLetter(props.title));

function onError(): void {
  failedUrl.value = props.iconUrl;
}
</script>

<template>
  <NAvatar
    v-if="src"
    class="plugin-icon"
    :size="size"
    :src="src"
    aria-hidden="true"
    @error="onError"
  />
  <NAvatar v-else class="plugin-icon" :size="size" aria-hidden="true">{{ initial }}</NAvatar>
</template>
