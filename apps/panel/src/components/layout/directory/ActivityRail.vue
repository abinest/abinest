<script setup lang="ts">
import { AtSignIcon, BellIcon, ListTreeIcon } from "@lucide/vue";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import EntryLogo from "@/components/layout/entry/EntryLogo.vue";
import { useMentionUnread } from "@/composables/useMentionUnread";
import { useNotificationUnread } from "@/composables/useNotificationUnread";
import {
  SIDEBAR_VIEWS,
  sidebarPanelId,
  sidebarTabId,
  type SidebarView,
  useSidebarView,
} from "@/composables/useSidebarView";

const props = defineProps<{ idBase: string }>();

const ICONS = { directory: ListTreeIcon, mentions: AtSignIcon, notifications: BellIcon };

const { t } = useI18n();
const { view: activeView, select } = useSidebarView();
const { badge: mentionBadge } = useMentionUnread();
const { badge: notificationBadge } = useNotificationUnread();

const tabs = ref<HTMLButtonElement[]>([]);

const badges = computed<Record<SidebarView, string | null>>(() => ({
  directory: null,
  mentions: mentionBadge.value,
  notifications: notificationBadge.value,
}));

function focusTab(index: number): void {
  const wrapped = (index + SIDEBAR_VIEWS.length) % SIDEBAR_VIEWS.length;
  tabs.value[wrapped]?.focus();
}
</script>

<template>
  <div class="activity-rail">
    <EntryLogo class="activity-rail-logo" />
    <div
      class="activity-rail-tabs"
      role="tablist"
      aria-orientation="vertical"
      :aria-label="t('sidebar.rail')"
    >
      <button
        v-for="(view, index) in SIDEBAR_VIEWS"
        :id="sidebarTabId(props.idBase, view)"
        :key="view"
        ref="tabs"
        type="button"
        role="tab"
        class="activity-rail-item"
        :data-view="view"
        :aria-selected="view === activeView"
        :aria-controls="view === activeView ? sidebarPanelId(props.idBase, view) : undefined"
        :aria-label="t(`sidebar.views.${view}`)"
        :title="t(`sidebar.views.${view}`)"
        :tabindex="view === activeView ? 0 : -1"
        @click="select(view)"
        @keydown.up.prevent="focusTab(index - 1)"
        @keydown.down.prevent="focusTab(index + 1)"
      >
        <component :is="ICONS[view]" :size="18" aria-hidden="true" />
        <span v-if="badges[view] !== null" class="activity-rail-count" aria-hidden="true">
          {{ badges[view] }}
        </span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.activity-rail {
  display: flex;
  flex-shrink: 0;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  box-sizing: border-box;
  width: var(--dir-rail-width);
  padding: 10px 0;
  border-inline-end: 1px solid var(--divider-color);
}

.activity-rail-logo {
  --logo-size: 28px;
}

.activity-rail-tabs {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.activity-rail-item {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: calc(var(--dir-rail-width) - 8px);
  height: calc(var(--dir-rail-width) - 8px);
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: var(--dir-radius, 6px);
  background: transparent;
  color: var(--text-color-3);
  cursor: pointer;
  transition:
    background-color 120ms ease-out,
    color 120ms ease-out;
}

.activity-rail-item:hover {
  background: var(--hover-color);
  color: var(--text-color-2);
}

.activity-rail-item[aria-selected="true"] {
  background: var(--pressed-color);
  color: var(--text-color-1);
}

.activity-rail-item:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: -2px;
}

.activity-rail-count {
  position: absolute;
  top: 1px;
  right: -1px;
  box-sizing: border-box;
  min-width: 15px;
  padding: 0 3px;
  border-radius: 999px;
  background: var(--error-color);
  color: var(--base-color);
  font-size: 10px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 15px;
  text-align: center;
  pointer-events: none;
}

@media (prefers-reduced-motion: reduce) {
  .activity-rail-item {
    transition: none;
  }
}
</style>
