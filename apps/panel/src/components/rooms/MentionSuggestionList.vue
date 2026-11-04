<script setup lang="ts">
import { NText } from "naive-ui";
import { storeToRefs } from "pinia";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import PresenceIndicator from "@/components/presence/PresenceIndicator.vue";
import { type MentionSuggestionItem } from "@/components/rooms/messageMention";
import { useThemeStore } from "@/stores/theme.store";

const props = defineProps<{
  items: MentionSuggestionItem[];
  command: (item: MentionSuggestionItem) => void;
}>();

const { t } = useI18n();
const { isDark } = storeToRefs(useThemeStore());
const selectedIndex = ref(0);

watch(
  () => props.items,
  () => {
    selectedIndex.value = 0;
  },
);

const empty = computed(() => props.items.length === 0);

function selectItem(index: number): void {
  const item = props.items[index];
  if (!item) {
    return;
  }
  props.command(item);
}

function onKeyDown(event: KeyboardEvent): boolean {
  if (event.key === "ArrowUp") {
    event.preventDefault();
    selectedIndex.value =
      (selectedIndex.value + props.items.length - 1) % Math.max(props.items.length, 1);
    return true;
  }
  if (event.key === "ArrowDown") {
    event.preventDefault();
    selectedIndex.value = (selectedIndex.value + 1) % Math.max(props.items.length, 1);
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
  <div class="mention-suggestion" :class="{ 'mention-suggestion--dark': isDark }" role="listbox">
    <NText v-if="empty" depth="3" class="mention-suggestion-empty">
      {{ t("rooms.mentionEmpty") }}
    </NText>
    <button
      v-for="(item, index) in items"
      :key="`${item.kind}:${item.id}`"
      type="button"
      class="mention-suggestion-item"
      :class="{ 'mention-suggestion-item--active': index === selectedIndex }"
      role="option"
      :aria-selected="index === selectedIndex"
      @mousedown.prevent="selectItem(index)"
    >
      <PresenceIndicator v-if="item.kind === 'user'" :user-id="item.id">
        <span class="mention-suggestion-dot" aria-hidden="true" />
      </PresenceIndicator>
      <span class="mention-suggestion-label">
        {{ item.kind === "everyone" ? t("rooms.mentionEveryone") : `@${item.label}` }}
      </span>
      <span v-if="item.kind === 'user'" class="mention-suggestion-meta">{{ item.email }}</span>
    </button>
  </div>
</template>

<style scoped>
.mention-suggestion {
  min-width: 12rem;
  max-width: 18rem;
  max-height: min(14rem, 40vh);
  overflow: auto;
  padding: 4px;
  border-radius: 8px;
  border: 1px solid color-mix(in srgb, #18181b 16%, transparent);
  background: #ffffff;
  color: #18181b;
  box-shadow: 0 8px 24px color-mix(in srgb, #000 12%, transparent);
}

.mention-suggestion--dark {
  border-color: color-mix(in srgb, #ffffff 16%, transparent);
  background: #18181c;
  color: #f3f3f3;
  box-shadow: 0 8px 24px color-mix(in srgb, #000 45%, transparent);
}

.mention-suggestion-empty {
  display: block;
  padding: 8px 10px;
}

.mention-suggestion-item {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  width: 100%;
  margin: 0;
  padding: 6px 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.mention-suggestion-dot {
  display: block;
  width: 18px;
  height: 18px;
}

.mention-suggestion-label,
.mention-suggestion-meta {
  min-width: 0;
}

.mention-suggestion-meta {
  flex: 1 0 100%;
  padding-left: 26px;
}

.mention-suggestion-item--active,
.mention-suggestion-item:hover {
  background: color-mix(in srgb, currentColor 10%, transparent);
}

.mention-suggestion-label {
  font-weight: 600;
}

.mention-suggestion-meta {
  font-size: 0.75rem;
  opacity: 0.7;
}
</style>
