<script setup lang="ts">
import { useQuery } from "@tanstack/vue-query";
import { NFlex, NTabPane, NTabs, NText } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import { queryKeys } from "@/api/query-keys";
import { systemApi } from "@/api/system.api";
import PageTitle from "@/components/page-title/PageTitle.vue";
import AboutSettingsTab from "@/components/settings/AboutSettingsTab.vue";
import AccessSettingsTab from "@/components/settings/AccessSettingsTab.vue";
import AuthenticationSettingsTab from "@/components/settings/AuthenticationSettingsTab.vue";
import EmailSettingsTab from "@/components/settings/EmailSettingsTab.vue";
import FilesSettingsTab from "@/components/settings/FilesSettingsTab.vue";
import GeneralSettingsTab from "@/components/settings/GeneralSettingsTab.vue";
import NotificationsSettingsTab from "@/components/settings/NotificationsSettingsTab.vue";
import PluginsSettingsTab from "@/components/settings/PluginsSettingsTab.vue";
import SettingsSaveBar from "@/components/settings/SettingsSaveBar.vue";
import UnsavedSettingsGuard from "@/components/settings/UnsavedSettingsGuard.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { provideSettingsSaveBar } from "@/composables/useSettingsSaveBar";

const TABS = [
  "general",
  "access",
  "authentication",
  "email",
  "notifications",
  "files",
  "plugins",
  "about",
] as const;
type Tab = (typeof TABS)[number];

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const { messageFor } = useErrorMessage();
const saveBarEntries = provideSettingsSaveBar();

const settingsQuery = useQuery({
  queryKey: queryKeys.system.settings,
  queryFn: () => systemApi.getSystemSettings(),
});

const tab = computed<Tab>(() => TABS.find((name) => name === route.query.tab) ?? "general");

function selectTab(name: string): void {
  void router.replace({ query: { ...route.query, tab: name } });
}
</script>

<template>
  <NFlex class="system-settings" vertical :size="16">
    <PageTitle :title="t('systemSettings.title')" :description="t('systemSettings.description')" />

    <NText v-if="settingsQuery.isPending.value" depth="3">{{ t("common.loading") }}</NText>
    <NText v-else-if="!settingsQuery.data.value" type="error">
      {{ messageFor(settingsQuery.error.value) }}
    </NText>

    <!-- `show:lazy` keeps visited tabs mounted so unsaved input survives. Without a `key`, panes
         are matched by position and still remount. -->
    <NTabs v-else type="line" :value="tab" @update:value="selectTab">
      <NTabPane
        key="general"
        name="general"
        :tab="t('systemSettings.tabs.general')"
        display-directive="show:lazy"
      >
        <GeneralSettingsTab
          :settings="settingsQuery.data.value.settings"
          :runtime="settingsQuery.data.value.runtime"
        />
      </NTabPane>
      <NTabPane
        key="access"
        name="access"
        :tab="t('systemSettings.tabs.access')"
        display-directive="show:lazy"
      >
        <AccessSettingsTab :settings="settingsQuery.data.value.settings" />
      </NTabPane>
      <NTabPane
        key="authentication"
        name="authentication"
        :tab="t('systemSettings.tabs.authentication')"
        display-directive="show:lazy"
      >
        <AuthenticationSettingsTab :settings="settingsQuery.data.value.settings" />
      </NTabPane>
      <NTabPane
        key="email"
        name="email"
        :tab="t('systemSettings.tabs.email')"
        display-directive="show:lazy"
      >
        <EmailSettingsTab
          :settings="settingsQuery.data.value.settings"
          :secrets-writable="settingsQuery.data.value.secretsWritable"
        />
      </NTabPane>
      <NTabPane
        key="notifications"
        name="notifications"
        :tab="t('systemSettings.tabs.notifications')"
        display-directive="show:lazy"
      >
        <NotificationsSettingsTab
          :settings="settingsQuery.data.value.settings"
          @open-email="selectTab('email')"
        />
      </NTabPane>
      <NTabPane
        key="files"
        name="files"
        :tab="t('systemSettings.tabs.files')"
        display-directive="show:lazy"
      >
        <FilesSettingsTab :settings="settingsQuery.data.value.settings" />
      </NTabPane>
      <NTabPane
        key="plugins"
        name="plugins"
        :tab="t('systemSettings.tabs.plugins')"
        display-directive="show:lazy"
      >
        <PluginsSettingsTab
          :settings="settingsQuery.data.value.settings"
          :secrets-writable="settingsQuery.data.value.secretsWritable"
        />
      </NTabPane>
      <NTabPane
        key="about"
        name="about"
        :tab="t('systemSettings.tabs.about')"
        display-directive="show:lazy"
      >
        <AboutSettingsTab :runtime="settingsQuery.data.value.runtime" />
      </NTabPane>
    </NTabs>

    <SettingsSaveBar :entries="saveBarEntries" />
    <UnsavedSettingsGuard :drafts="saveBarEntries" />
  </NFlex>
</template>

<style scoped>
.system-settings {
  max-width: 1200px;
}
</style>
