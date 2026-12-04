<script setup lang="ts">
import { type MessageAuthor } from "@abinest/contracts";
import { ScreenShareIcon } from "@lucide/vue";
import { NIcon, NTag, NText } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import CallGroupFace from "@/components/call/CallGroupFace.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";

const props = withDefaults(
  defineProps<{
    label: string;
    /** Absent for a group call, which shows the group icon. */
    person?: Pick<MessageAuthor, "id" | "name" | "email" | "avatarUpdatedAt">;
    status?: string;
    size?: number;
    ringing?: boolean;
    live?: boolean;
    muted?: boolean;
    sharer?: string | null;
    sharingId?: string;
    ownSharing?: boolean;
    ownSharingId?: string;
  }>(),
  {
    person: undefined,
    status: "",
    size: 36,
    ringing: false,
    live: false,
    muted: false,
    sharer: null,
    sharingId: undefined,
    ownSharing: false,
    ownSharingId: undefined,
  },
);

const { t } = useI18n();
const sharingLabel = computed(() => t("calls.screen.peerSharing", { name: props.sharer ?? "" }));
</script>

<template>
  <span class="call-identity">
    <span class="call-identity-face" :class="{ 'call-identity-face--ringing': ringing }">
      <PersonAvatar v-if="person" :person="person" :size="size" />
      <CallGroupFace v-else :size="size" />
    </span>
    <span class="call-identity-copy">
      <NText class="call-identity-name" strong>{{ label }}</NText>
      <span class="call-identity-meta">
        <NText v-if="live" class="call-identity-live" type="success" aria-hidden="true" />
        <NText class="call-identity-status" depth="3">{{ status }}</NText>
        <NTag v-if="muted" class="call-identity-muted" type="warning" size="tiny" round>
          {{ t("calls.mutedBadge") }}
        </NTag>
        <span
          v-if="ownSharing"
          :id="ownSharingId"
          class="call-identity-own-share"
          role="img"
          :aria-label="t('calls.screen.sharing')"
          :title="t('calls.screen.sharing')"
        >
          <NTag type="warning" size="tiny" round>{{ t("calls.screen.sharingBadge") }}</NTag>
        </span>
        <span
          v-if="sharer !== null"
          :id="sharingId"
          class="call-identity-sharing"
          role="img"
          :aria-label="sharingLabel"
          :title="sharingLabel"
        >
          <NText type="primary">
            <NIcon :size="14"><ScreenShareIcon /></NIcon>
          </NText>
        </span>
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
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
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

.call-identity-own-share,
.call-identity-sharing {
  display: flex;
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
