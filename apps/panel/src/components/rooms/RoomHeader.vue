<script setup lang="ts">
import { type MessageAuthor, type Room } from "@app/contracts";
import {
  EllipsisIcon,
  HashIcon,
  MessagesSquareIcon,
  PhoneIcon,
  SearchIcon,
  UsersIcon,
} from "@lucide/vue";
import { NButton, NFlex, NTag, NText } from "naive-ui";
import { computed, type Component } from "vue";
import { useI18n } from "vue-i18n";

import PersonAvatar from "@/components/rooms/PersonAvatar.vue";

const props = defineProps<{
  room: Room;
}>();

const { t } = useI18n();

const peer = computed<MessageAuthor | null>(() =>
  props.room.kind === "PRIVATE" ? props.room.otherUser : null,
);

const groupFaces = computed(() => {
  if (props.room.kind !== "GROUP") {
    return [];
  }
  return props.room.participants.slice(0, 4).map((participant) => ({
    id: participant.userId,
    email: participant.email,
    name: participant.name,
    avatarUpdatedAt: null as string | null,
  }));
});

const title = computed(() => {
  if (props.room.kind === "PRIVATE") {
    return personLabel(peer.value);
  }
  return props.room.name;
});

const subtitle = computed(() => {
  if (props.room.kind === "PRIVATE") {
    const person = peer.value;
    if (!person) {
      return t("rooms.directMessage");
    }
    const name = person.name?.trim() ?? "";
    if (name.length > 0) {
      return person.email;
    }
    return t("rooms.directMessage");
  }
  if (props.room.kind === "GROUP") {
    return t("rooms.memberCount", { count: props.room.participants.length });
  }
  if (props.room.kind === "ANNOUNCEMENT") {
    return t("rooms.thread");
  }
  if (props.room.kind === "CHAT") {
    return t("rooms.chat");
  }
  return null;
});

const kindIcon = computed<Component | null>(() => {
  switch (props.room.kind) {
    case "ANNOUNCEMENT":
      return MessagesSquareIcon;
    case "CHAT":
      return HashIcon;
    case "GROUP":
      return UsersIcon;
    default:
      return null;
  }
});

const archived = computed(() => props.room.archivedAt != null);
const isPrivate = computed(() => props.room.kind === "PRIVATE");
const isGroup = computed(() => props.room.kind === "GROUP");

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
  <header class="room-header" :data-kind="room.kind">
    <div class="room-header-surface">
      <NFlex
        class="room-header-main"
        align="center"
        justify="space-between"
        :size="14"
        :wrap="false"
      >
        <NFlex class="room-header-identity" align="center" :size="14" :wrap="false">
          <div v-if="isPrivate && peer" class="room-header-avatar">
            <PersonAvatar :person="peer" :size="44" />
          </div>
          <div v-else-if="isGroup" class="room-header-stack" aria-hidden="true">
            <PersonAvatar
              v-for="(face, index) in groupFaces"
              :key="face.id"
              class="room-header-stack-face"
              :style="{ zIndex: groupFaces.length - index }"
              :person="face"
              :size="28"
            />
            <div v-if="groupFaces.length === 0" class="room-header-glyph">
              <UsersIcon :size="18" />
            </div>
          </div>
          <div v-else class="room-header-glyph">
            <component :is="kindIcon" v-if="kindIcon" :size="18" />
          </div>

          <div class="room-header-text">
            <NTag v-if="archived" size="small" round :bordered="false" type="warning">
              {{ t("rooms.archived") }}
            </NTag>
            <h1 class="room-header-title">{{ title }}</h1>
            <NText v-if="subtitle" class="room-header-subtitle" depth="3">{{ subtitle }}</NText>
          </div>
        </NFlex>

        <NFlex class="room-header-actions" align="center" :size="2" :wrap="false">
          <NButton
            quaternary
            circle
            size="small"
            :title="t('rooms.searchInRoom')"
            :aria-label="t('rooms.searchInRoom')"
          >
            <SearchIcon :size="18" />
          </NButton>
          <NButton
            quaternary
            circle
            size="small"
            :title="t('rooms.startCall')"
            :aria-label="t('rooms.startCall')"
          >
            <PhoneIcon :size="18" />
          </NButton>
          <NButton
            quaternary
            circle
            size="small"
            :title="t('rooms.moreActions')"
            :aria-label="t('rooms.moreActions')"
          >
            <EllipsisIcon :size="18" />
          </NButton>
        </NFlex>
      </NFlex>
    </div>
  </header>
</template>

<style scoped>
.room-header {
  flex: 0 0 auto;
}

.room-header-surface {
  padding: 14px 16px;
  border: 1px solid var(--n-border-color);
  border-radius: 14px;
  background: var(--n-card-color);
  box-shadow: 0 10px 18px -12px color-mix(in srgb, var(--primary-color) 18%, transparent);
}

.room-header-main,
.room-header-identity,
.room-header-text {
  min-width: 0;
}

.room-header-identity,
.room-header-text {
  flex: 1 1 auto;
}

.room-header-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.room-header-actions {
  flex: 0 0 auto;
}

.room-header-avatar {
  flex: 0 0 auto;
}

.room-header-glyph {
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  width: 40px;
  height: 40px;
  color: var(--n-text-color-2);
  border-radius: 10px;
  background: color-mix(in srgb, var(--n-text-color) 5%, var(--n-card-color));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--n-border-color) 80%, transparent);
}

.room-header-stack {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  padding-right: 8px;
}

.room-header-stack-face {
  margin-right: -8px;
  box-shadow: 0 0 0 2px var(--n-card-color);
}

.room-header-title {
  margin: 0;
  overflow: hidden;
  font-size: 1.25rem;
  font-weight: 650;
  line-height: 1.25;
  letter-spacing: -0.02em;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.room-header-subtitle {
  overflow: hidden;
  font-size: 0.8125rem;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
