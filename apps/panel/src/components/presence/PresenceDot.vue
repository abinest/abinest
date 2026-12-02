<script setup lang="ts">
import { type DisplayedPresence, type UserAvailability } from "@abinest/contracts";
import { computed } from "vue";

import { presenceTone } from "@/lib/presence-tone";

const props = withDefaults(
  defineProps<{
    status: DisplayedPresence | UserAvailability;
    size?: number;
  }>(),
  { size: 8 },
);

const tone = computed(() => presenceTone(props.status));
const style = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
}));
</script>

<template>
  <span class="presence-dot" :class="`presence-dot--${tone}`" :style="style" aria-hidden="true" />
</template>

<style scoped>
.presence-dot {
  display: inline-block;
  flex-shrink: 0;
  border-radius: 999px;
  box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--card-color) 30%, transparent);
}

.presence-dot--available {
  background: var(--success-color);
}

.presence-dot--away {
  background: var(--warning-color);
}

.presence-dot--busy {
  background: var(--error-color);
}

/* The text color is translucent in dark mode and the dot sits on an avatar. */
.presence-dot--offline {
  background: linear-gradient(var(--text-color-3), var(--text-color-3)), var(--card-color);
}
</style>
