<script setup lang="ts">
import { type SystemSettingsRuntime } from "@abinest/contracts";
import { useQuery } from "@tanstack/vue-query";
import { NButton, NDescriptions, NDescriptionsItem, NFlex } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { queryKeys } from "@/api/query-keys";
import { systemApi } from "@/api/system.api";
import SettingsSection from "@/components/settings/SettingsSection.vue";

const props = defineProps<{ runtime: SystemSettingsRuntime }>();

const { t } = useI18n();

// Shared with the update banner's cache entry.
const updateQuery = useQuery({
  queryKey: queryKeys.system.update,
  queryFn: () => systemApi.getUpdateStatus(),
  refetchOnWindowFocus: false,
  retry: false,
});

const update = computed(() => {
  const status = updateQuery.data.value;
  return status && status.status !== "unknown" ? status : null;
});

function onOff(value: boolean): string {
  return value ? t("systemSettings.about.enabled") : t("systemSettings.about.disabled");
}

const MODE_KEYS: Record<string, string> = {
  production: "systemSettings.about.modeProduction",
  development: "systemSettings.about.modeDevelopment",
  test: "systemSettings.about.modeTest",
};

function serverMode(nodeEnv: string): string {
  const key = MODE_KEYS[nodeEnv];
  return key ? t(key) : nodeEnv;
}

const environment = computed(() => [
  {
    key: "mode",
    label: t("systemSettings.about.serverMode"),
    value: serverMode(props.runtime.nodeEnv),
  },
  {
    key: "storage",
    label: t("systemSettings.about.storage"),
    value:
      props.runtime.storageDriver === "s3"
        ? t("systemSettings.about.storageS3")
        : t("systemSettings.about.storageFs"),
  },
  {
    key: "realtime",
    label: t("systemSettings.about.realtimeRedis"),
    value: onOff(props.runtime.realtimeRedisEnabled),
  },
  {
    key: "delivery",
    label: t("systemSettings.about.notificationDelivery"),
    value:
      props.runtime.notificationBackend === "redis"
        ? t("systemSettings.about.backendRedis")
        : t("systemSettings.about.backendInProcess"),
  },
]);
</script>

<template>
  <div class="settings-about">
    <SettingsSection
      :title="t('systemSettings.about.releaseTitle')"
      :description="t('systemSettings.about.releaseDescription')"
    >
      <NDescriptions :column="1" label-placement="left">
        <NDescriptionsItem :label="t('systemSettings.about.version')">
          {{ runtime.version }}
        </NDescriptionsItem>
        <NDescriptionsItem v-if="update" :label="t('systemSettings.about.updateStatus')">
          <NFlex v-if="update.status === 'available'" :size="8">
            <span>{{ t("systemSettings.about.updateAvailable", { latest: update.latest }) }}</span>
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
          </NFlex>
          <template v-else>{{ t("systemSettings.about.upToDate") }}</template>
        </NDescriptionsItem>
      </NDescriptions>
    </SettingsSection>
    <SettingsSection
      divided
      :title="t('systemSettings.about.environmentTitle')"
      :description="t('systemSettings.about.environmentDescription')"
    >
      <NDescriptions :column="1" label-placement="left">
        <NDescriptionsItem v-for="item in environment" :key="item.key" :label="item.label">
          {{ item.value }}
        </NDescriptionsItem>
      </NDescriptions>
    </SettingsSection>
  </div>
</template>
