<script setup lang="ts">
import { NButton, NCard, NCollapse, NCollapseItem, NFlex, NText, useMessage } from "naive-ui";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import { type SaveBarEntry } from "@/composables/useSettingsSaveBar";

const props = defineProps<{ entries: Set<SaveBarEntry> }>();

const { t, locale } = useI18n();
const message = useMessage();

const changed = computed(() => [...props.entries].filter((entry) => entry.dirty.value));
const invalid = computed(() => changed.value.filter((entry) => entry.invalid.value));
const failed = computed(() => changed.value.filter((entry) => entry.error.value));
const saving = ref(false);

const rows = computed(() =>
  changed.value.flatMap((entry) =>
    entry.changes().map((change) => ({ ...change, key: `${entry.label()}.${change.field}` })),
  ),
);

function names(entries: SaveBarEntry[]): string {
  return new Intl.ListFormat(locale.value).format(entries.map((entry) => entry.label()));
}

// One at a time: two forms can patch the same group, and the later response must win.
async function saveAll(): Promise<void> {
  saving.value = true;
  const results: boolean[] = [];
  for (const entry of changed.value) {
    results.push(await entry.save());
  }
  saving.value = false;
  if (results.every(Boolean)) {
    message.success(t("systemSettings.saved"));
  }
}

function discardAll(): void {
  for (const entry of changed.value) {
    entry.reset();
  }
}
</script>

<template>
  <Transition name="settings-save-bar">
    <NCard
      v-if="changed.length > 0"
      class="settings-save-bar"
      size="small"
      role="region"
      :aria-label="t('systemSettings.saveBar.label')"
    >
      <NFlex vertical :size="8">
        <NCollapse v-if="rows.length > 0">
          <NCollapseItem name="changes" :title="t('systemSettings.saveBar.changes', rows.length)">
            <div class="settings-changes">
              <div v-for="row in rows" :key="row.key" class="settings-change">
                <NText>{{ row.label }}</NText>
                <span class="settings-change-values">
                  <NText depth="3" delete :title="t('systemSettings.saveBar.from')">
                    {{ row.from }}
                  </NText>
                  <NText depth="3" aria-hidden="true">→</NText>
                  <NText strong :title="t('systemSettings.saveBar.to')">{{ row.to }}</NText>
                </span>
              </div>
            </div>
          </NCollapseItem>
        </NCollapse>
        <NText v-for="entry in failed" :key="entry.label()" type="error">
          {{ entry.label() }}: {{ entry.error.value }}
        </NText>
        <NFlex align="center" justify="space-between" :size="12">
          <NText
            class="settings-save-bar-status"
            :type="invalid.length > 0 ? 'error' : 'default'"
            aria-live="polite"
          >
            {{
              invalid.length > 0
                ? t("systemSettings.saveBar.invalid", { sections: names(invalid) })
                : t("systemSettings.saveBar.unsaved", { sections: names(changed) })
            }}
          </NText>
          <NFlex class="settings-save-bar-actions" :size="8">
            <NButton class="settings-discard" :disabled="saving" @click="discardAll">
              {{ t("systemSettings.saveBar.discard") }}
            </NButton>
            <NButton
              class="settings-save-all"
              type="primary"
              :loading="saving"
              :disabled="invalid.length > 0"
              @click="saveAll"
            >
              {{ t("common.save") }}
            </NButton>
          </NFlex>
        </NFlex>
      </NFlex>
    </NCard>
  </Transition>
</template>

<style scoped>
.settings-save-bar {
  position: sticky;
  bottom: 16px;
  z-index: 3;
  box-shadow: 0 4px 16px rgb(0 0 0 / 0.18);
}

.settings-save-bar-status {
  flex: 1 1 14rem;
  min-width: 0;
}

.settings-save-bar-actions {
  margin-left: auto;
}

.settings-changes {
  max-height: 40vh;
  overflow-y: auto;
  font-variant-numeric: tabular-nums;
}

.settings-change {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 4px 16px;
  padding: 4px 0;
}

.settings-change-values {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-left: auto;
}

.settings-save-bar-enter-active,
.settings-save-bar-leave-active {
  transition:
    opacity 0.2s cubic-bezier(0.16, 1, 0.3, 1),
    transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}

.settings-save-bar-enter-from,
.settings-save-bar-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

@media (prefers-reduced-motion: reduce) {
  .settings-save-bar-enter-active,
  .settings-save-bar-leave-active {
    transition: none;
  }
}
</style>

<style>
/* Naive's content wrappers clip overflow, which would pin the bar to them and not the viewport. */
.n-layout-content:has(.settings-save-bar),
.n-layout-content > .n-layout-scroll-container:has(.settings-save-bar) {
  overflow: visible;
}
</style>
