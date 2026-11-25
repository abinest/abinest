<script setup lang="ts">
import { NAlert, NButton, NFlex, NText } from "naive-ui";
import { useI18n } from "vue-i18n";

import { useUpdateBanner } from "@/composables/useUpdateBanner";

const { t } = useI18n();
const { update, dismissing, dismissError, dismissShown } = useUpdateBanner();
</script>

<template>
  <NAlert v-if="update" class="update-banner" type="info" :title="t('update.title')">
    <NFlex vertical :size="8">
      <span>{{ t("update.body", { latest: update.latest, current: update.current }) }}</span>
      <NFlex :size="8" align="center">
        <NButton
          v-if="update.releaseUrl"
          tag="a"
          text
          type="primary"
          :href="update.releaseUrl"
          target="_blank"
          rel="noopener noreferrer"
        >
          {{ t("update.releaseNotes") }}
        </NButton>
        <NButton size="small" :loading="dismissing" @click="dismissShown">
          {{ t("update.dismiss") }}
        </NButton>
      </NFlex>
      <NText v-if="dismissError" type="error">{{ dismissError }}</NText>
    </NFlex>
  </NAlert>
</template>

<style scoped>
.update-banner {
  flex: none;
  margin: 12px 16px 0;
}
</style>
