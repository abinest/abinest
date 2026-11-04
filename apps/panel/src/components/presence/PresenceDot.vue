<script setup lang="ts">
import { type DisplayedPresence, type UserAvailability } from "@app/contracts";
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
  <span
    class="presence-dot"
    :class="`presence-dot--${tone}`"
    :style="style"
    aria-hidden="true"
  />
</template>

<style scoped>
.presence-dot {
  display: inline-block;
  flex-shrink: 0;
  border-radius: 999px;
  box-shadow: 0 0 0 1.5px var(--n-color, #fff);
}

.presence-dot--available {
  background: #18a058;
}

.presence-dot--away {
  background: #f0a020;
}

.presence-dot--busy {
  background: #d03050;
}

.presence-dot--offline {
  background: #8b8f97;
}

:global([data-theme="dark"]) .presence-dot--available {
  background: #63e2b7;
}

:global([data-theme="dark"]) .presence-dot--away {
  background: #f2c97d;
}

:global([data-theme="dark"]) .presence-dot--busy {
  background: #e88080;
}

:global([data-theme="dark"]) .presence-dot--offline {
  background: #6b6f76;
}
</style>
