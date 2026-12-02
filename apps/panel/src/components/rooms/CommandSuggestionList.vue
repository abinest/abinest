<script setup lang="ts">
import { NSkeleton, NTag, NText } from "naive-ui";
import { computed, nextTick, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import { type CommandSuggestionItem } from "@/components/rooms/messageCommand";

const props = withDefaults(
  defineProps<{
    items: CommandSuggestionItem[];
    loading?: boolean;
    command: (item: CommandSuggestionItem) => void;
  }>(),
  { loading: false },
);

const { t } = useI18n();
const selectedIndex = ref(0);
const listEl = ref<HTMLElement | null>(null);

watch(
  () => props.items,
  () => {
    selectedIndex.value = 0;
  },
);

watch(selectedIndex, async () => {
  await nextTick();
  listEl.value
    ?.querySelector<HTMLElement>("[data-command-active='true']")
    ?.scrollIntoView({ block: "nearest" });
});

const empty = computed(() => !props.loading && props.items.length === 0);

function selectItem(index: number): void {
  const item = props.items[index];
  if (item) {
    props.command(item);
  }
}

function onKeyDown(event: KeyboardEvent): boolean {
  if (props.loading || props.items.length === 0) {
    return event.key === "Enter" || event.key === "ArrowUp" || event.key === "ArrowDown";
  }
  if (event.key === "ArrowUp") {
    event.preventDefault();
    selectedIndex.value = (selectedIndex.value + props.items.length - 1) % props.items.length;
    return true;
  }
  if (event.key === "ArrowDown") {
    event.preventDefault();
    selectedIndex.value = (selectedIndex.value + 1) % props.items.length;
    return true;
  }
  if (event.key === "Enter") {
    event.preventDefault();
    selectItem(selectedIndex.value);
    return true;
  }
  return false;
}

defineExpose({ onKeyDown });
</script>

<template>
  <div
    ref="listEl"
    class="command-suggestion"
    role="listbox"
    :aria-label="t('rooms.commandHint')"
    :aria-busy="loading || undefined"
  >
    <div v-if="loading" class="command-suggestion-pending" aria-live="polite">
      <NSkeleton v-for="n in 3" :key="n" text class="command-suggestion-skeleton" />
    </div>
    <NText v-else-if="empty" depth="3" class="command-suggestion-empty">
      {{ t("rooms.commandEmpty") }}
    </NText>
    <template v-else>
      <button
        v-for="(item, index) in items"
        :key="item.name"
        type="button"
        class="command-suggestion-item"
        :class="{ 'command-suggestion-item--active': index === selectedIndex }"
        role="option"
        :aria-selected="index === selectedIndex"
        :data-command-active="index === selectedIndex ? 'true' : undefined"
        @mouseenter="selectedIndex = index"
        @mousedown.prevent="selectItem(index)"
      >
        <span class="command-suggestion-copy">
          <span class="command-suggestion-label">/{{ item.name }}</span>
          <span v-if="item.description" class="command-suggestion-meta">
            {{ item.description }}
          </span>
        </span>
        <NTag
          v-if="index === selectedIndex"
          size="small"
          :bordered="false"
          class="command-suggestion-hint"
        >
          ↵
        </NTag>
      </button>
    </template>
  </div>
</template>

<style scoped>
.command-suggestion {
  min-width: 14rem;
  max-width: 20rem;
  max-height: min(16rem, 44vh);
  overflow: auto;
  padding: 4px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--popover-color);
  color: var(--text-color-1);
  box-shadow: var(--box-shadow-2);
  scrollbar-width: thin;
}

.command-suggestion-empty {
  display: block;
  padding: 12px;
  text-align: center;
}

.command-suggestion-pending {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px;
}

.command-suggestion-skeleton {
  width: 70%;
}

.command-suggestion-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  margin: 0;
  padding: 6px 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.command-suggestion-item--active,
.command-suggestion-item:hover {
  background: color-mix(in srgb, var(--primary-color) 12%, transparent);
}

.command-suggestion-copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.command-suggestion-label,
.command-suggestion-meta {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.command-suggestion-label {
  font-size: 14px;
  font-weight: 600;
  line-height: 1.3;
}

.command-suggestion-meta {
  font-size: 12px;
  line-height: 1.3;
  color: var(--text-color-3);
}

.command-suggestion-hint {
  flex-shrink: 0;
}
</style>
