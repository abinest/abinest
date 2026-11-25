<script setup lang="ts">
import { UsersIcon } from "@lucide/vue";
import { NSkeleton, NTag, NText } from "naive-ui";
import { storeToRefs } from "pinia";
import { computed, nextTick, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import PresenceIndicator from "@/components/presence/PresenceIndicator.vue";
import { type MentionSuggestionItem } from "@/components/rooms/messageMention";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useThemeStore } from "@/stores/theme.store";

const props = withDefaults(
  defineProps<{
    items: MentionSuggestionItem[];
    loading?: boolean;
    command: (item: MentionSuggestionItem) => void;
  }>(),
  { loading: false },
);

const { t } = useI18n();
const { isDark } = storeToRefs(useThemeStore());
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
    ?.querySelector<HTMLElement>("[data-mention-active='true']")
    ?.scrollIntoView({ block: "nearest" });
});

const empty = computed(() => !props.loading && props.items.length === 0);

function selectItem(index: number): void {
  const item = props.items[index];
  if (!item) {
    return;
  }
  props.command(item);
}

function onKeyDown(event: KeyboardEvent): boolean {
  if (props.loading || props.items.length === 0) {
    return event.key === "Enter" || event.key === "ArrowUp" || event.key === "ArrowDown";
  }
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
  <div
    ref="listEl"
    class="mention-suggestion"
    :class="{ 'mention-suggestion--dark': isDark }"
    role="listbox"
    :aria-busy="loading || undefined"
  >
    <div v-if="loading" class="mention-suggestion-pending" aria-live="polite">
      <div v-for="n in 3" :key="n" class="mention-suggestion-skeleton">
        <NSkeleton circle :width="28" :height="28" />
        <div class="mention-suggestion-skeleton-copy">
          <NSkeleton text class="mention-suggestion-skeleton-wide" />
          <NSkeleton text class="mention-suggestion-skeleton-narrow" />
        </div>
      </div>
      <span class="mention-suggestion-sr">{{ t("common.loading") }}</span>
    </div>
    <NText v-else-if="empty" depth="3" class="mention-suggestion-empty">
      {{ t("rooms.mentionEmpty") }}
    </NText>
    <template v-else>
      <button
        v-for="(item, index) in items"
        :key="`${item.kind}:${item.id}`"
        type="button"
        class="mention-suggestion-item"
        :class="{ 'mention-suggestion-item--active': index === selectedIndex }"
        role="option"
        :aria-selected="index === selectedIndex"
        :data-mention-active="index === selectedIndex ? 'true' : undefined"
        @mouseenter="selectedIndex = index"
        @mousedown.prevent="selectItem(index)"
      >
        <PresenceIndicator v-if="item.kind === 'user'" :user-id="item.id">
          <PersonAvatar
            :person="{
              id: item.id,
              name: item.name,
              email: item.email,
              avatarUpdatedAt: item.avatarUpdatedAt,
            }"
            :size="28"
          />
        </PresenceIndicator>
        <span v-else class="mention-suggestion-everyone" aria-hidden="true">
          <UsersIcon :size="15" />
        </span>
        <span class="mention-suggestion-copy">
          <span class="mention-suggestion-label">
            {{ item.kind === "everyone" ? t("rooms.mentionEveryone") : item.label }}
          </span>
          <span v-if="item.kind === 'user'" class="mention-suggestion-meta">{{ item.email }}</span>
        </span>
        <NTag
          v-if="index === selectedIndex"
          size="small"
          :bordered="false"
          class="mention-suggestion-hint"
        >
          ↵
        </NTag>
      </button>
    </template>
  </div>
</template>

<style scoped>
.mention-suggestion {
  position: relative;
  min-width: 14rem;
  max-width: 20rem;
  max-height: min(16rem, 44vh);
  overflow: auto;
  padding: 4px;
  border: 1px solid rgb(224, 224, 230);
  border-radius: 8px;
  background: #ffffff;
  color: rgb(31, 34, 37);
  box-shadow:
    0 10px 28px -8px color-mix(in srgb, #000 18%, transparent),
    0 2px 8px -2px color-mix(in srgb, #000 8%, transparent);
  scrollbar-width: thin;
  animation: mention-suggestion-in 140ms cubic-bezier(0.16, 1, 0.3, 1);
}

.mention-suggestion--dark {
  border-color: rgba(255, 255, 255, 0.24);
  background: rgb(16, 16, 20);
  color: rgba(255, 255, 255, 0.9);
  box-shadow:
    0 12px 32px -8px color-mix(in srgb, #000 55%, transparent),
    0 2px 10px -2px color-mix(in srgb, #000 35%, transparent);
}

.mention-suggestion-empty {
  display: block;
  padding: 12px 12px;
  text-align: center;
}

.mention-suggestion-pending {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 2px 0;
}

.mention-suggestion-skeleton {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 8px;
}

.mention-suggestion-skeleton-copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.mention-suggestion-skeleton-wide {
  width: 62%;
}

.mention-suggestion-skeleton-narrow {
  width: 42%;
}

.mention-suggestion-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.mention-suggestion-item {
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
  transition: background-color 120ms ease;
}

.mention-suggestion-item--active,
.mention-suggestion-item:hover {
  background: color-mix(in srgb, var(--primary-color) 12%, transparent);
}

.mention-suggestion-everyone {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--primary-color) 14%, transparent);
  color: var(--primary-color);
}

.mention-suggestion-copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.mention-suggestion-label,
.mention-suggestion-meta {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mention-suggestion-label {
  font-size: 14px;
  font-weight: 600;
  line-height: 1.3;
}

.mention-suggestion-meta {
  font-size: 12px;
  line-height: 1.3;
  color: color-mix(in srgb, currentColor 58%, transparent);
}

.mention-suggestion-hint {
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

@keyframes mention-suggestion-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .mention-suggestion {
    animation: none;
  }

  .mention-suggestion-item {
    transition: none;
  }
}
</style>
