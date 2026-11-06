<script setup lang="ts">
import { SearchIcon } from "@lucide/vue";
import { NIcon, NInput, NTag } from "naive-ui";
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

function onActivate(event: MouseEvent | KeyboardEvent): void {
  event.preventDefault();
  toggle();
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === "Enter" || event.key === " ") {
    onActivate(event);
  }
}
</script>

<template>
  <NInput
    class="directory-search"
    :class="{ 'directory-search--open': open }"
    readonly
    size="small"
    :placeholder="t('nav.searchTrigger')"
    :value="open ? t('nav.search') : ''"
    :aria-label="t('nav.search')"
    :aria-expanded="open"
    :aria-haspopup="true"
    :title="`${t('nav.search')} (${modKey}K)`"
    @mousedown="onActivate"
    @keydown="onKeydown"
  >
    <template #prefix>
      <NIcon :size="15" :component="SearchIcon" />
    </template>
    <template #suffix>
      <NTag size="small" :bordered="false" class="directory-search-kbd">{{ modKey }}K</NTag>
    </template>
  </NInput>
</template>

<style scoped>
.directory-search {
  width: 100%;
  cursor: pointer;
}

.directory-search :deep(.n-input) {
  --n-height: 34px;
  --n-border-radius: 3px;
  cursor: pointer;
}

.directory-search :deep(.n-input__input-el) {
  cursor: pointer;
}

.directory-search--open :deep(.n-input) {
  --n-border: 1px solid color-mix(in srgb, var(--primary-color) 35%, var(--n-border-color));
  --n-border-hover: 1px solid color-mix(in srgb, var(--primary-color) 45%, var(--n-border-color));
  --n-color: color-mix(in srgb, var(--primary-color) 8%, var(--n-color));
}

.directory-search-kbd {
  pointer-events: none;
  font-variant-numeric: tabular-nums;
}
</style>
