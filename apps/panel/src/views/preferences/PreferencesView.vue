<script setup lang="ts">
import { useQuery } from "@tanstack/vue-query";
import { NFlex, NTabPane, NTabs, NText } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import { preferencesApi } from "@/api/preferences.api";
import { queryKeys } from "@/api/query-keys";
import PageTitle from "@/components/page-title/PageTitle.vue";
import AppearancePreferencesTab from "@/components/preferences/AppearancePreferencesTab.vue";
import NotificationPreferencesTab from "@/components/preferences/NotificationPreferencesTab.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";

const TABS = ["appearance", "notifications"] as const;
type Tab = (typeof TABS)[number];

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const { messageFor } = useErrorMessage();

const preferencesQuery = useQuery({
  queryKey: queryKeys.preferences,
  queryFn: () => preferencesApi.get(),
});

const tab = computed<Tab>(() => TABS.find((name) => name === route.query.tab) ?? "appearance");

function selectTab(name: string): void {
  void router.replace({ query: { ...route.query, tab: name } });
}
</script>

<template>
  <NFlex class="preferences" vertical :size="16">
    <PageTitle :title="t('preferences.title')" :description="t('preferences.description')" />

    <NText v-if="preferencesQuery.isPending.value" depth="3">{{ t("common.loading") }}</NText>
    <NText v-else-if="!preferencesQuery.data.value" type="error">
      {{ messageFor(preferencesQuery.error.value) }}
    </NText>

    <!-- `show:lazy` keeps visited tabs mounted so unsaved input survives. Without a `key`, panes
         are matched by position and still remount. -->
    <NTabs v-else type="line" :value="tab" @update:value="selectTab">
      <NTabPane
        key="appearance"
        name="appearance"
        :tab="t('preferences.tabs.appearance')"
        display-directive="show:lazy"
      >
        <AppearancePreferencesTab :preferences="preferencesQuery.data.value" />
      </NTabPane>
      <NTabPane
        key="notifications"
        name="notifications"
        :tab="t('preferences.tabs.notifications')"
        display-directive="show:lazy"
      >
        <NotificationPreferencesTab :preferences="preferencesQuery.data.value" />
      </NTabPane>
    </NTabs>
  </NFlex>
</template>

<style scoped>
.preferences {
  max-width: 1200px;
}
</style>
