<script setup lang="ts">
import { NText } from "naive-ui";
import { computed, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import SetupGuide from "@/components/dashboard/SetupGuide.vue";
import { useDirectoryQuery } from "@/composables/useDirectoryQuery";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { firstActiveRoom, setupStep } from "@/lib/panel-landing";

const { t } = useI18n();
const router = useRouter();
const { messageFor } = useErrorMessage();
const directoryQuery = useDirectoryQuery();

const roomId = computed(() => {
  const directory = directoryQuery.data.value;
  if (!directory) {
    return null;
  }
  return firstActiveRoom(directory);
});

const step = computed(() => {
  const directory = directoryQuery.data.value;
  if (!directory || roomId.value) {
    return null;
  }
  return setupStep(directory);
});

watch(
  roomId,
  (next) => {
    if (!next) {
      return;
    }
    void router.replace({ name: "rooms", params: { roomId: next } });
  },
  { immediate: true },
);
</script>

<template>
  <NText v-if="directoryQuery.isPending.value" depth="3">{{ t("common.loading") }}</NText>
  <NText v-else-if="directoryQuery.isError.value" type="error">
    {{ messageFor(directoryQuery.error.value) }}
  </NText>
  <SetupGuide v-else-if="step" :step="step" />
</template>
