<script setup lang="ts">
import { SearchIcon } from "@lucide/vue";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { useShellSearch } from "@/composables/useShellSearch";

const { t } = useI18n();
const { open, toggle } = useShellSearch();

const modKey = computed(() =>
  /Mac|iPhone|iPad/i.test(navigator.platform) || /Mac OS X/i.test(navigator.userAgent)
    ? "⌘"
    : "Ctrl",
);
</script>

<template>
  <button
    type="button"
    class="directory-search"
    :class="{ 'directory-search--open': open }"
    :aria-label="t('nav.search')"
    :aria-expanded="open"
    aria-haspopup="dialog"
    :title="`${t('nav.search')} (${modKey}K)`"
    @click="toggle"
  >
    <SearchIcon :size="14" aria-hidden="true" />
    <span class="directory-search-label">{{ t("nav.searchTrigger") }}</span>
    <kbd class="directory-search-kbd">{{ modKey }}K</kbd>
  </button>
</template>

<style scoped>
.directory-search {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: var(--dir-row-height, 32px);
  min-height: 32px;
  margin: 0;
  padding: 0 5px 0 10px;
  border: 1px solid var(--divider-color);
  border-radius: var(--dir-radius, 6px);
  background: var(--modal-color);
  color: var(--text-color-3);
  font: inherit;
  font-size: 13px;
  text-align: start;
  cursor: pointer;
  transition: border-color 120ms ease-out;
}

.directory-search:hover {
  border-color: color-mix(in srgb, var(--text-color-2) 26%, transparent);
}

.directory-search:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: -1px;
}

.directory-search--open {
  border-color: var(--primary-color);
}

.directory-search-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.directory-search-kbd {
  padding: 0 5px;
  border: 1px solid var(--divider-color);
  border-radius: 4px;
  font-family: inherit;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  line-height: 18px;
}

@media (prefers-reduced-motion: reduce) {
  .directory-search {
    transition: none;
  }
}
</style>
