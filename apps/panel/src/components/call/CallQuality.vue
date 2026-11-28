<script setup lang="ts">
import { SignalHighIcon, SignalIcon, SignalLowIcon, SignalZeroIcon } from "@lucide/vue";
import { NFlex, NIcon, NText } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { type CallConnectionQuality } from "@/lib/call-media";

const props = defineProps<{ quality: CallConnectionQuality }>();

const { t } = useI18n();

const LEVELS = {
  excellent: { icon: SignalIcon, type: undefined },
  good: { icon: SignalHighIcon, type: undefined },
  poor: { icon: SignalLowIcon, type: "warning" },
  lost: { icon: SignalZeroIcon, type: "error" },
} as const;

const level = computed(() =>
  props.quality === "unknown" ? null : { name: props.quality, ...LEVELS[props.quality] },
);
</script>

<template>
  <NText
    v-if="level"
    class="call-quality"
    :type="level.type"
    :depth="level.type ? undefined : 3"
    :data-quality="level.name"
  >
    <NFlex align="center" :size="4" :wrap="false">
      <NIcon :size="14"><component :is="level.icon" /></NIcon>
      <span>{{ t(`calls.quality.${level.name}`) }}</span>
    </NFlex>
  </NText>
</template>

<style scoped>
.call-quality {
  font-size: 12px;
  line-height: 1.3;
}
</style>
