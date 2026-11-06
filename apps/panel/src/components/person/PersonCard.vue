<script setup lang="ts">
import { NText } from "naive-ui";
import { computed } from "vue";

import PresenceIndicator from "@/components/presence/PresenceIndicator.vue";
import PresenceStatusCaption from "@/components/presence/PresenceStatusCaption.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { type PersonIdentity } from "@/stores/person-profile.store";

const props = withDefaults(
  defineProps<{
    person: PersonIdentity;
    density?: "compact" | "full";
  }>(),
  {
    density: "compact",
  },
);

const emit = defineEmits<{
  activate: [];
}>();

const displayName = computed(() => {
  const name = props.person.name?.trim() ?? "";
  if (name.length > 0) {
    return name;
  }
  return props.person.email;
});

const showEmail = computed(() => {
  if (props.density !== "full") {
    return false;
  }
  const name = props.person.name?.trim() ?? "";
  return name.length > 0 && props.person.email !== name;
});

const avatarSize = computed(() => (props.density === "full" ? 56 : 40));
const isFull = computed(() => props.density === "full");

function onActivate(): void {
  emit("activate");
}
</script>

<template>
  <div
    class="person-card"
    :class="{ 'person-card--full': isFull, 'person-card--compact': !isFull }"
    :role="isFull ? undefined : 'button'"
    :tabindex="isFull ? undefined : 0"
    @click="!isFull && onActivate()"
    @keydown.enter.prevent="!isFull && onActivate()"
    @keydown.space.prevent="!isFull && onActivate()"
  >
    <PresenceIndicator :user-id="person.id">
      <PersonAvatar :person="person" :size="avatarSize" />
    </PresenceIndicator>
    <div class="person-card-copy">
      <NText class="person-card-name">{{ displayName }}</NText>
      <NText v-if="showEmail" class="person-card-email" depth="3">
        {{ person.email }}
      </NText>
      <PresenceStatusCaption :user-id="person.id" />
    </div>
  </div>
</template>

<style scoped>
.person-card {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-width: 0;
}

.person-card--compact {
  width: 100%;
  padding: 8px 10px;
  cursor: pointer;
  border-radius: 8px;
}

.person-card--compact:hover,
.person-card--compact:focus-visible {
  background-color: color-mix(in srgb, var(--primary-color) 8%, transparent);
  outline: none;
}

.person-card--compact .person-card-name {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1.3;
}

.person-card--compact .person-card-copy {
  gap: 3px;
  padding-top: 1px;
}

.person-card--full {
  gap: 14px;
  align-items: flex-start;
}

.person-card--full .person-card-name {
  font-size: 1.125rem;
  font-weight: 650;
  letter-spacing: -0.02em;
  line-height: 1.25;
}

.person-card--full .person-card-copy {
  gap: 4px;
  padding-top: 2px;
}

.person-card-copy {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-width: 0;
}

.person-card-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.person-card-email {
  overflow: hidden;
  font-size: 12px;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
