<script setup lang="ts">
import { ChevronLeftIcon } from "@lucide/vue";
import { useQuery } from "@tanstack/vue-query";
import {
  NA,
  NAlert,
  NEmpty,
  NFlex,
  NIcon,
  NImage,
  NImageGroup,
  NSkeleton,
  NTag,
  NText,
} from "naive-ui";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { RouterLink, useRoute } from "vue-router";

import { pluginsApi } from "@/api/plugins.api";
import { queryKeys } from "@/api/query-keys";
import PageTitle from "@/components/page-title/PageTitle.vue";
import PluginActionButtons from "@/components/plugins/PluginActionButtons.vue";
import PluginIcon from "@/components/plugins/PluginIcon.vue";
import PluginUninstallDialog from "@/components/plugins/PluginUninstallDialog.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { needsPluginReload, usePluginActions } from "@/composables/usePluginActions";
import { renderPluginChangelog, repositoryUrl } from "@/lib/plugin-changelog";
import { categoryOf, entryTitle } from "@/lib/plugin-listing";
import {
  PLUGIN_NOTICE_KEYS,
  PLUGIN_STATE_KEYS,
  PLUGIN_STATE_TAG_TYPES,
  derivePluginState,
} from "@/lib/plugin-state";

const { t, locale } = useI18n();
const route = useRoute();
const { messageFor } = useErrorMessage();

const {
  busy,
  errors,
  uninstallTarget,
  uninstallError,
  uninstalling,
  onInstall,
  onUpdate,
  onToggle,
  onUninstall,
  onConfirmUninstall,
  onDialogVisibility,
} = usePluginActions();

const pluginId = computed(() => String(route.params.pluginId));

const listQuery = useQuery({
  queryKey: queryKeys.plugins.list,
  queryFn: () => pluginsApi.list(),
});

const registryAvailable = computed(() => listQuery.data.value?.registry.available ?? true);
const item = computed(
  () => listQuery.data.value?.data.find((entry) => entry.pluginId === pluginId.value) ?? null,
);
const derived = computed(() =>
  item.value === null ? null : derivePluginState(item.value, registryAvailable.value),
);

const title = computed(() => (item.value === null ? pluginId.value : entryTitle(item.value)));
const category = computed(() => (item.value === null ? null : categoryOf(item.value)));
const releases = computed(() => item.value?.registry?.releases ?? []);
const installedVersion = computed(() => item.value?.install?.version ?? null);
const newestStable = computed(() => releases.value.find((release) => !release.prerelease) ?? null);
const note = computed(() => {
  const notice = derived.value?.notice ?? null;
  return notice === null ? null : t(PLUGIN_NOTICE_KEYS[notice]);
});

const repository = computed(() => item.value?.registry?.repository ?? null);
const repositoryLink = computed(() =>
  repository.value === null ? null : repositoryUrl(repository.value),
);

const failedScreenshots = ref<ReadonlySet<string>>(new Set());
const screenshots = computed(() =>
  (item.value?.listing.screenshotUrls ?? [])
    .map((url, index) => ({ url, position: index + 1 }))
    .filter((screenshot) => !failedScreenshots.value.has(screenshot.url)),
);

function onScreenshotError(url: string): void {
  failedScreenshots.value = new Set([...failedScreenshots.value, url]);
}

const changelogUrl = computed(() => item.value?.listing.changelogUrl ?? null);
const changelogQuery = useQuery({
  queryKey: computed(() => queryKeys.plugins.changelog(changelogUrl.value ?? "")),
  queryFn: () => pluginsApi.changelog(changelogUrl.value ?? ""),
  enabled: computed(() => changelogUrl.value !== null),
});
const changelogHtml = computed(() => renderPluginChangelog(changelogQuery.data.value ?? ""));

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale.value, { dateStyle: "medium" }).format(date);
}
</script>

<template>
  <NFlex vertical class="plugin-detail">
    <PageTitle :title="title">
      <template #leading>
        <RouterLink class="plugin-detail-back" :to="{ name: 'plugins' }">
          <NIcon><ChevronLeftIcon /></NIcon>
          {{ t("plugins.detail.back") }}
        </RouterLink>
      </template>
    </PageTitle>

    <NText v-if="listQuery.isError.value" type="error">
      {{ messageFor(listQuery.error.value) }}
    </NText>
    <div v-else-if="listQuery.isPending.value" class="plugin-detail-skeleton" aria-busy="true">
      <NSkeleton height="64px" />
      <NSkeleton height="120px" />
      <NText depth="3" class="plugin-detail-sr-only">{{ t("plugins.loading") }}</NText>
    </div>
    <NEmpty
      v-else-if="item === null || derived === null"
      :description="t('plugins.detail.notFound')"
    >
      <template #extra>
        <RouterLink :to="{ name: 'plugins' }">{{ t("plugins.detail.back") }}</RouterLink>
      </template>
    </NEmpty>

    <template v-else>
      <NAlert v-if="!registryAvailable" type="warning" :show-icon="false">
        {{ t("plugins.registryDown") }}
      </NAlert>
      <NAlert v-if="needsPluginReload" type="info" :show-icon="false">
        {{ t("plugins.reloadHint") }}
      </NAlert>

      <header class="plugin-detail-header">
        <PluginIcon :icon-url="item.listing.iconUrl" :title="title" :size="56" />

        <div class="plugin-detail-summary">
          <NFlex align="center" :size="8" :wrap="true">
            <NTag
              size="small"
              round
              :type="PLUGIN_STATE_TAG_TYPES[derived.state]"
              :bordered="false"
            >
              {{ t(PLUGIN_STATE_KEYS[derived.state]) }}
            </NTag>
            <NTag v-if="category" size="small">{{ t(`plugins.categoryNames.${category}`) }}</NTag>
            <NText depth="3" class="plugin-detail-meta">{{ item.pluginId }}</NText>
          </NFlex>
          <NText v-if="item.listing.description" depth="2" class="plugin-detail-description">
            {{ item.listing.description }}
          </NText>
          <NText v-if="newestStable" depth="3" class="plugin-detail-meta">
            {{
              t("plugins.detail.published", {
                date: formatDate(newestStable.publishedAt),
              })
            }}
            · {{ newestStable.version }}
          </NText>
          <NText v-if="note" depth="3" class="plugin-detail-meta">{{ note }}</NText>
          <NText v-if="errors[item.pluginId]" type="error" class="plugin-detail-meta">
            {{ errors[item.pluginId] }}
          </NText>
        </div>

        <PluginActionButtons
          :plugin-id="item.pluginId"
          :actions="derived.actions"
          :busy-action="busy[item.pluginId] ?? null"
          @install="onInstall"
          @update="onUpdate"
          @toggle="onToggle"
          @uninstall="onUninstall"
        />
      </header>

      <section v-if="screenshots.length > 0" class="plugin-detail-section">
        <NText strong class="plugin-detail-section-title">
          {{ t("plugins.detail.screenshots") }}
        </NText>
        <NImageGroup>
          <div class="plugin-detail-screenshots">
            <NImage
              v-for="screenshot in screenshots"
              :key="screenshot.url"
              class="plugin-detail-screenshot"
              :src="screenshot.url"
              :alt="
                t('plugins.detail.screenshotAlt', { name: title, position: screenshot.position })
              "
              :img-props="{ loading: 'lazy' }"
              @error="onScreenshotError(screenshot.url)"
            />
          </div>
        </NImageGroup>
      </section>

      <section v-if="changelogUrl !== null" class="plugin-detail-section">
        <NText strong class="plugin-detail-section-title">
          {{ t("plugins.detail.changelog") }}
        </NText>
        <NText v-if="changelogQuery.isPending.value" depth="3">
          {{ t("plugins.detail.changelogLoading") }}
        </NText>
        <NText v-else-if="changelogQuery.isError.value" type="error">
          {{ t("plugins.detail.changelogFailed") }}
        </NText>
        <!-- eslint-disable-next-line vue/no-v-html -- renderPluginChangelog sanitizes this HTML. -->
        <div v-else class="plugin-changelog" v-html="changelogHtml"></div>
      </section>

      <section v-if="releases.length > 0" class="plugin-detail-section">
        <NText strong class="plugin-detail-section-title">{{ t("plugins.detail.versions") }}</NText>
        <ul class="plugin-detail-versions">
          <li v-for="release in releases" :key="release.version" class="plugin-detail-version">
            <NText strong class="plugin-detail-version-number">{{ release.version }}</NText>
            <NText depth="3" class="plugin-detail-meta">
              {{ t("plugins.detail.published", { date: formatDate(release.publishedAt) }) }}
            </NText>
            <NTag v-if="release.prerelease" size="small">{{ t("plugins.detail.prerelease") }}</NTag>
            <NTag v-if="!release.compatible" size="small" type="warning">
              {{ t("plugins.detail.incompatible") }}
            </NTag>
            <NTag v-if="release.version === installedVersion" size="small" type="success">
              {{ t("plugins.detail.installed") }}
            </NTag>
          </li>
        </ul>
      </section>

      <NText v-if="repository" depth="3" class="plugin-detail-meta">
        {{ t("plugins.detail.repository") }}:
        <NA v-if="repositoryLink" :href="repositoryLink" target="_blank" rel="noopener noreferrer">
          {{ repository }}
        </NA>
        <template v-else>{{ repository }}</template>
      </NText>
    </template>

    <PluginUninstallDialog
      :show="uninstallTarget !== null"
      :plugin-id="uninstallTarget ?? ''"
      :loading="uninstalling"
      :error="uninstallError"
      @update:show="onDialogVisibility"
      @confirm="onConfirmUninstall"
    />
  </NFlex>
</template>

<style scoped>
.plugin-detail-back {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  width: fit-content;
  color: var(--text-color-2);
  text-decoration: none;
}

.plugin-detail-back:hover {
  color: var(--primary-color);
}

.plugin-detail-skeleton {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.plugin-detail-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

.plugin-detail-header {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: start;
  gap: 16px;
}

.plugin-detail-summary {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.plugin-detail-description {
  overflow-wrap: anywhere;
}

.plugin-detail-meta {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.plugin-detail-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.plugin-detail-section-title {
  font-size: 13px;
}

.plugin-detail-screenshots {
  display: flex;
  gap: 12px;
  overflow-x: auto;
  padding-bottom: 4px;
}

.plugin-detail-screenshot :deep(img) {
  display: block;
  height: 180px;
  width: auto;
  max-width: none;
  border-radius: var(--border-radius);
  cursor: zoom-in;
}

.plugin-detail-versions {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}

.plugin-detail-version {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px 0;
  border-bottom: 1px solid var(--divider-color);
}

.plugin-detail-version:last-child {
  border-bottom: none;
}

.plugin-detail-version-number {
  font-variant-numeric: tabular-nums;
}

.plugin-changelog {
  min-width: 0;
  overflow-wrap: anywhere;
  line-height: 1.6;
  color: var(--text-color-2);
}

.plugin-changelog :deep(h1),
.plugin-changelog :deep(h2),
.plugin-changelog :deep(h3),
.plugin-changelog :deep(h4),
.plugin-changelog :deep(h5),
.plugin-changelog :deep(h6) {
  margin: 16px 0 6px;
  font-size: 15px;
  color: var(--text-color-1);
}

.plugin-changelog :deep(h1:first-child),
.plugin-changelog :deep(h2:first-child),
.plugin-changelog :deep(h3:first-child) {
  margin-top: 0;
}

.plugin-changelog :deep(p) {
  margin: 0 0 8px;
}

.plugin-changelog :deep(ul),
.plugin-changelog :deep(ol) {
  margin: 0 0 8px;
  padding-left: 1.25rem;
}

.plugin-changelog :deep(a) {
  color: var(--primary-color);
}

.plugin-changelog :deep(code),
.plugin-changelog :deep(pre) {
  border-radius: var(--border-radius);
  background: var(--action-color);
}

.plugin-changelog :deep(code) {
  padding: 1px 4px;
}

.plugin-changelog :deep(pre) {
  margin: 0 0 8px;
  padding: 8px 12px;
  overflow-x: auto;
}

.plugin-changelog :deep(pre code) {
  padding: 0;
}

.plugin-changelog :deep(blockquote) {
  margin: 0 0 8px;
  padding: 4px 12px;
  border-radius: var(--border-radius);
  background: var(--action-color);
  color: var(--text-color-3);
}

.plugin-changelog :deep(hr) {
  border: none;
  border-top: 1px solid var(--divider-color);
}

@media (max-width: 560px) {
  .plugin-detail-header {
    grid-template-columns: auto minmax(0, 1fr);
  }

  .plugin-detail-header > :last-child {
    grid-column: 1 / -1;
  }
}
</style>
