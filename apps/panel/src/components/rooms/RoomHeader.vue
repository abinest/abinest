<script setup lang="ts">
import { type MessageAuthor, type Room } from "@abinest/contracts";
import { HashIcon, MessagesSquareIcon, UsersIcon } from "@lucide/vue";
import { NAvatar, NButton, NIcon, NTag, NText } from "naive-ui";
import { computed, type Component } from "vue";
import { useI18n } from "vue-i18n";

import PersonHotspot from "@/components/person/PersonHotspot.vue";
import PresenceIndicator from "@/components/presence/PresenceIndicator.vue";
import PresenceStatusCaption from "@/components/presence/PresenceStatusCaption.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { usePluginRoomType } from "@/composables/usePluginRoomType";

const props = defineProps<{
  room: Room;
}>();

const emit = defineEmits<{
  openRoster: [];
}>();

defineSlots<{
  actions?: () => unknown;
}>();

const { t } = useI18n();
const pluginType = usePluginRoomType(() => props.room.plugin);

const peer = computed<MessageAuthor | null>(() =>
  props.room.kind === "PRIVATE" ? props.room.otherUser : null,
);

const groupFaces = computed(() => {
  if (props.room.kind !== "GROUP") {
    return [];
  }
  return props.room.participants.slice(0, 3).map((participant) => ({
    id: participant.userId,
    email: participant.email,
    name: participant.name,
    avatarUpdatedAt: participant.avatarUpdatedAt,
  }));
});

const groupOverflow = computed(() =>
  Math.max(props.room.participants.length - groupFaces.value.length, 0),
);

const title = computed(() => {
  if (props.room.kind === "PRIVATE") {
    return personLabel(peer.value);
  }
  return props.room.name;
});

const kindLabel = computed(() => {
  switch (props.room.kind) {
    case "PRIVATE":
      return t("rooms.directMessage");
    case "GROUP":
      return t("rooms.group");
    case "ANNOUNCEMENT":
      return t("rooms.thread");
    case "CHAT":
      return t("rooms.chat");
    case "PLUGIN":
      return pluginType.value.label;
  }
});

const detail = computed(() => {
  if (props.room.kind === "PRIVATE") {
    const person = peer.value;
    const name = person?.name?.trim() ?? "";
    if (person && name.length > 0) {
      return person.email;
    }
    return null;
  }
  return null;
});

const kindIcon = computed<Component | null>(() => {
  switch (props.room.kind) {
    case "ANNOUNCEMENT":
      return MessagesSquareIcon;
    case "CHAT":
      return HashIcon;
    case "PLUGIN":
      return pluginType.value.icon;
    case "GROUP":
      return UsersIcon;
    case "PRIVATE":
      return null;
  }
});

const archived = computed(
  () =>
    props.room.archivedAt != null || (props.room.kind === "GROUP" && props.room.hiddenAt != null),
);
const isPrivate = computed(() => props.room.kind === "PRIVATE");
const isGroup = computed(() => props.room.kind === "GROUP");
const showsRoster = computed(
  () =>
    props.room.leftAt == null &&
    (props.room.kind === "GROUP" ||
      props.room.kind === "ANNOUNCEMENT" ||
      props.room.kind === "CHAT"),
);
const memberCountLabel = computed(() =>
  t("rooms.memberCount", { count: props.room.participants.length }),
);

function personLabel(person: MessageAuthor | null): string {
  if (!person) {
    return "";
  }
  const name = person.name?.trim() ?? "";
  if (name.length > 0) {
    return name;
  }
  return person.email;
}
</script>

<template>
  <header class="room-header" :data-kind="room.kind" aria-labelledby="room-header-title">
    <div v-if="isPrivate && peer" class="room-header-mark">
      <PersonHotspot :person="peer">
        <PresenceIndicator :user-id="peer.id">
          <PersonAvatar :person="peer" :size="28" />
        </PresenceIndicator>
      </PersonHotspot>
    </div>
    <div v-else-if="isGroup" class="room-header-stack" aria-hidden="true">
      <PresenceIndicator
        v-for="face in groupFaces"
        :key="face.id"
        class="room-header-stack-face"
        :user-id="face.id"
      >
        <PersonAvatar :person="face" :size="22" />
      </PresenceIndicator>
      <NAvatar v-if="groupOverflow > 0" class="room-header-stack-overflow" round :size="22">
        +{{ groupOverflow }}
      </NAvatar>
      <NIcon v-if="groupFaces.length === 0" class="room-header-kind" :size="16">
        <UsersIcon />
      </NIcon>
    </div>
    <NIcon v-else-if="kindIcon" class="room-header-kind" :size="16" aria-hidden="true">
      <component :is="kindIcon" />
    </NIcon>

    <div class="room-header-copy">
      <div class="room-header-heading">
        <h1 id="room-header-title" class="room-header-title">
          <PersonHotspot v-if="isPrivate && peer" :person="peer">
            <span>{{ title }}</span>
          </PersonHotspot>
          <template v-else>{{ title }}</template>
        </h1>
        <NTag size="small" :bordered="false">{{ kindLabel }}</NTag>
        <NTag v-if="archived" size="small" round :bordered="false" type="warning">
          {{ t("rooms.archived") }}
        </NTag>
      </div>
      <div v-if="isPrivate && peer" class="room-header-meta">
        <PresenceStatusCaption :user-id="peer.id" />
        <NText v-if="detail" class="room-header-detail" depth="3">{{ detail }}</NText>
      </div>
      <NText v-else-if="detail" class="room-header-detail" depth="3">{{ detail }}</NText>
    </div>

    <div v-if="showsRoster || $slots.actions" class="room-header-actions">
      <slot name="actions" />
      <NButton
        v-if="showsRoster"
        quaternary
        class="room-header-people"
        :aria-label="t('rooms.rosterOpen', { count: room.participants.length })"
        @click="emit('openRoster')"
      >
        <template #icon>
          <NIcon :size="16">
            <UsersIcon />
          </NIcon>
        </template>
        <span class="room-header-people-count">{{ memberCountLabel }}</span>
      </NButton>
    </div>
  </header>
</template>

<style scoped>
.room-header {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 10px;
  min-width: 0;
  min-height: 40px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--divider-color);
}

.room-header-mark,
.room-header-kind,
.room-header-stack,
.room-header-actions {
  flex: 0 0 auto;
}

.room-header-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
}

.room-header-people {
  height: auto;
}

.room-header-people-count {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  line-height: 1.3;
}

@media (max-width: 640px) {
  .room-header-people-count {
    display: none;
  }
}

.room-header-kind {
  color: var(--text-color-2);
}

.room-header-stack {
  display: flex;
  align-items: center;
  padding-right: 6px;
}

.room-header-stack-face {
  margin-right: -6px;
  border: 2px solid var(--body-color);
}

.room-header-stack-face:nth-child(1) {
  z-index: 4;
}

.room-header-stack-face:nth-child(2) {
  z-index: 3;
}

.room-header-stack-face:nth-child(3) {
  z-index: 2;
}

.room-header-stack-overflow {
  z-index: 1;
  margin-right: -6px;
  border: 2px solid var(--body-color);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}

.room-header-copy {
  flex: 1 1 auto;
  min-width: 0;
}

.room-header-heading {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.room-header-title {
  flex: 0 1 auto;
  min-width: 0;
  margin: 0;
  overflow: hidden;
  font-size: 1.125rem;
  font-weight: 650;
  line-height: 1.25;
  letter-spacing: -0.02em;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.room-header-heading :deep(.n-tag) {
  flex-shrink: 0;
}

.room-header-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  min-width: 0;
  margin-top: 3px;
}

.room-header-detail {
  display: block;
  overflow: hidden;
  margin-top: 1px;
  font-size: 12px;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.room-header-meta .room-header-detail {
  margin-top: 0;
}

.room-header-meta .room-header-detail::before {
  content: "·";
  margin-right: 10px;
  color: var(--text-color-3);
}
</style>
