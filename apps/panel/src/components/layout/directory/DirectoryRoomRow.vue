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
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import DirectoryAction from "@/components/layout/directory/DirectoryAction.vue";
import DirectoryUnreadCount from "@/components/layout/directory/DirectoryUnreadCount.vue";

const props = defineProps<{
  room: WorkspaceRoom;
  active: boolean;
  editing: boolean;
  busy: boolean;
}>();

const emit = defineEmits<{ open: []; rename: []; toggleArchive: [] }>();

const { t } = useI18n();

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
        <HashIcon v-if="room.kind === 'CHAT'" :size="15" aria-hidden="true" />
        <MessagesSquareIcon v-else :size="15" aria-hidden="true" />
      </span>
      <span class="directory-sr-only">
        {{ room.kind === "CHAT" ? t("rooms.chat") : t("rooms.thread") }}
      </span>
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
