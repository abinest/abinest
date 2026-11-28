<script setup lang="ts">
import { type MessageAuthor } from "@abinest/contracts";
import { NTag, NText } from "naive-ui";
import { useI18n } from "vue-i18n";

import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { personLabel } from "@/lib/person-label";

withDefaults(
  defineProps<{
    person: Pick<MessageAuthor, "id" | "name" | "email" | "avatarUpdatedAt">;
    status?: string;
    size?: number;
    ringing?: boolean;
    live?: boolean;
    muted?: boolean;
    announce?: boolean;
  }>(),
  { status: "", size: 36, ringing: false, live: false, muted: false, announce: false },
);

const { t } = useI18n();
</script>

<template>
  <span class="call-identity">
    <span class="call-identity-face" :class="{ 'call-identity-face--ringing': ringing }">
      <PersonAvatar :person="person" :size="size" />
    </span>
    <span class="call-identity-copy">
      <NText class="call-identity-name" strong>{{ personLabel(person) }}</NText>
      <span class="call-identity-meta">
        <NText v-if="live" class="call-identity-live" type="success" aria-hidden="true" />
        <NText class="call-identity-status" depth="3" :role="announce ? 'status' : undefined">
          {{ status }}
        </NText>
        <NTag v-if="muted" class="call-identity-muted" type="warning" size="tiny" round>
          {{ t("calls.mutedBadge") }}
        </NTag>
      </span>
    </span>
  </span>
</template>

<style scoped>
.call-identity {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  text-align: start;
}

.call-identity-face {
  position: relative;
  display: flex;
  flex-shrink: 0;
  margin: 3px;
}

.call-identity-face--ringing::after {
  position: absolute;
  inset: -3px;
  border: 2px solid var(--primary-color);
  border-radius: 50%;
  content: "";
  pointer-events: none;
  animation: call-ring 1.6s cubic-bezier(0.16, 1, 0.3, 1) infinite;
}

.call-identity-copy {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}

.call-identity-name {
  overflow: hidden;
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.call-identity-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.call-identity-live {
  width: 7px;
  height: 7px;
  flex-shrink: 0;
  border-radius: 50%;
  background: currentColor;
}

.call-identity-status {
  overflow: hidden;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.call-identity-muted {
  flex-shrink: 0;
}

@keyframes call-ring {
  from {
    opacity: 1;
    transform: scale(0.94);
  }

  to {
    opacity: 0;
    transform: scale(1.22);
  }
}

@media (prefers-reduced-motion: reduce) {
  .call-identity-face--ringing::after {
    animation: none;
  }
}
</style>
