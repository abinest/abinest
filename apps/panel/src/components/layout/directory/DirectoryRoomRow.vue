<script setup lang="ts">
import { type WorkspaceRoom } from "@abinest/contracts";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  GripVerticalIcon,
  HashIcon,
  MessagesSquareIcon,
  PencilIcon,
} from "@lucide/vue";
import { NIcon } from "naive-ui";
import { computed, type Component } from "vue";
import { useI18n } from "vue-i18n";

import DirectoryAction from "@/components/layout/directory/DirectoryAction.vue";
import DirectoryUnreadCount from "@/components/layout/directory/DirectoryUnreadCount.vue";
import { usePluginRoomType } from "@/composables/usePluginRoomType";

const props = defineProps<{
  room: WorkspaceRoom;
  active: boolean;
  editing: boolean;
  busy: boolean;
}>();

const emit = defineEmits<{ open: []; rename: []; toggleArchive: [] }>();

const { t } = useI18n();

const pluginType = usePluginRoomType(() => props.room.plugin);

const kind = computed<{ icon: Component; label: string }>(() => {
  switch (props.room.kind) {
    case "CHAT":
      return { icon: HashIcon, label: t("rooms.chat") };
    case "ANNOUNCEMENT":
      return { icon: MessagesSquareIcon, label: t("rooms.thread") };
    case "PLUGIN":
      return pluginType.value;
  }
});

const archived = computed(() => props.room.archivedAt !== null);
const draggable = computed(() => props.editing && !archived.value);
</script>

<template>
  <div
    class="directory-room-item directory-row"
    :class="{
      'directory-row--active': active,
      'directory-row--unread': room.unreadCount > 0,
      'directory-row--archived': archived,
    }"
    :data-id="room.id"
  >
    <span v-if="draggable" class="directory-drag-handle" :title="t('directory.reorder')">
      <GripVerticalIcon :size="14" aria-hidden="true" />
    </span>
    <button
      type="button"
      class="directory-row-main directory-room-button"
      :aria-current="active ? 'page' : undefined"
      @click="emit('open')"
    >
      <span v-if="!draggable" class="directory-glyph">
        <NIcon :size="15" aria-hidden="true">
          <component :is="kind.icon" />
        </NIcon>
      </span>
      <span class="directory-sr-only">{{ kind.label }}</span>
      <span class="directory-label" :title="room.name">{{ room.name }}</span>
      <ArchiveIcon v-if="archived" class="directory-state-glyph" :size="13" aria-hidden="true" />
      <DirectoryUnreadCount :count="room.unreadCount" />
    </button>
    <span v-if="editing" class="directory-row-actions directory-row-actions--pinned">
      <DirectoryAction
        v-if="!archived"
        :icon="PencilIcon"
        :label="t('directory.rename')"
        @click="emit('rename')"
      />
      <DirectoryAction
        :icon="archived ? ArchiveRestoreIcon : ArchiveIcon"
        :label="archived ? t('directory.restore') : t('directory.archive')"
        :loading="busy"
        @click="emit('toggleArchive')"
      />
    </span>
  </div>
</template>

<style>
.directory-row {
  position: relative;
  display: flex;
  align-items: center;
  min-width: 0;
  border-radius: var(--dir-radius);
  color: var(--text-color-2);
  transition: background-color 120ms ease-out;
}

.directory-row:hover {
  background: var(--hover-color);
}

.directory-row:has(> .directory-row-main:active) {
  background: var(--pressed-color);
}

.directory-row--unread {
  color: var(--text-color-2);
  font-weight: 600;
}

.directory-row--archived {
  color: var(--text-color-3);
}

.directory-row--active,
.directory-row--active:hover {
  background: color-mix(in srgb, var(--primary-color) 14%, transparent);
  color: var(--text-color-2);
  font-weight: 600;
}

.directory-row--active .directory-glyph {
  color: var(--primary-color);
}

.directory-row-main {
  display: flex;
  flex: 1 1 0;
  align-items: center;
  gap: 8px;
  min-width: 0;
  height: var(--dir-row-height);
  margin: 0;
  padding: 0 8px;
  border: 0;
  border-radius: var(--dir-radius);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: start;
  cursor: pointer;
}

.directory-row-main:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: -2px;
}

.directory-glyph {
  display: inline-flex;
  flex: 0 0 20px;
  align-items: center;
  justify-content: center;
  color: var(--text-color-3);
}

.directory-label {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.directory-state-glyph {
  flex-shrink: 0;
  color: var(--text-color-3);
}

.directory-row-actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  padding-inline-end: 3px;
}

.directory-drag-handle {
  display: inline-flex;
  flex: 0 0 20px;
  align-items: center;
  align-self: stretch;
  justify-content: center;
  margin-inline-start: 8px;
  color: var(--text-color-3);
  cursor: grab;
  touch-action: none;
}

.directory-drag-handle:active {
  cursor: grabbing;
}

.directory-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
}

/* Hidden with opacity so the controls stay in the tab order. */
@media (hover: hover) {
  .directory-row-actions:not(.directory-row-actions--pinned) {
    opacity: 0;
  }

  .directory-row:hover > .directory-row-actions,
  .directory-row:focus-within > .directory-row-actions,
  .directory-row > .directory-row-actions:has(.directory-action--open) {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .directory-row {
    transition: none;
  }
}
</style>
