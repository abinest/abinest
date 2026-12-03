<script setup lang="ts">
import {
  type MessageAuthor,
  type MessageCall,
  type MessageSystemEvent,
  type RoomKind,
} from "@abinest/contracts";
import {
  PhoneIcon,
  PhoneIncomingIcon,
  PhoneMissedIcon,
  PhoneOffIcon,
  PhoneOutgoingIcon,
} from "@lucide/vue";
import { NCard, NFlex, NIcon, NText } from "naive-ui";
import { type Component, computed } from "vue";
import { useI18n } from "vue-i18n";

import { formatCallDuration } from "@/lib/call-duration";
import { personLabel } from "@/lib/person-label";

const props = withDefaults(
  defineProps<{
    event: MessageSystemEvent;
    actor: Pick<MessageAuthor, "name" | "email">;
    subject: Pick<MessageAuthor, "name" | "email"> | null;
    body: string;
    time: string;
    focused?: boolean;
    call?: MessageCall | null;
    viewerId?: string | null;
    roomKind?: RoomKind | null;
  }>(),
  { focused: false, call: null, viewerId: null, roomKind: null },
);

const { t } = useI18n();

interface CallRecord {
  title: string;
  icon: Component;
  tone: "success" | "error" | undefined;
  duration: string | null;
}

function toCallRecord(call: MessageCall | null): CallRecord {
  const generic: CallRecord = {
    title: t("rooms.system.call.generic"),
    icon: PhoneIcon,
    tone: undefined,
    duration: null,
  };
  if (!call) {
    return generic;
  }
  const outgoing = call.callerId === props.viewerId;
  // A group rings everyone, so only its caller has a side: nobody else is shown as having missed it.
  const observed = props.roomKind === "GROUP" && !outgoing;
  const side = outgoing ? "Outgoing" : "Incoming";
  const actor = personLabel(props.actor);
  const titled = (key: string) => t(`rooms.system.call.${key}`, { actor });

  if (call.outcome === "COMPLETED") {
    if (!call.answeredAt) {
      return generic;
    }
    return {
      title: titled(observed ? "completedGroup" : `completed${side}`),
      icon: outgoing ? PhoneOutgoingIcon : PhoneIncomingIcon,
      tone: "success",
      duration: formatCallDuration(Date.parse(call.endedAt) - Date.parse(call.answeredAt)),
    };
  }
  if (observed) {
    return {
      ...generic,
      title: titled(`${call.outcome.toLowerCase()}Group`),
      icon: call.outcome === "DECLINED" ? PhoneOffIcon : PhoneIcon,
    };
  }
  if (call.outcome === "DECLINED") {
    return { ...generic, title: titled(`declined${side}`), icon: PhoneOffIcon };
  }
  // To the person who was called, a cancelled call is one they missed, as their notification says.
  if (!outgoing) {
    return {
      title: titled("missedIncoming"),
      icon: PhoneMissedIcon,
      tone: "error",
      duration: null,
    };
  }
  const key = call.outcome === "MISSED" ? "missedOutgoing" : "cancelledOutgoing";
  return { ...generic, title: titled(key), icon: PhoneOutgoingIcon };
}

const record = computed(() => (props.event === "CALL" ? toCallRecord(props.call) : null));

const sentence = computed(() => {
  const key =
    props.event === "GROUP_RENAMED" && props.body === "" ? "GROUP_NAME_CLEARED" : props.event;
  return t(`rooms.system.${key}`, {
    actor: personLabel(props.actor),
    subject: props.subject ? personLabel(props.subject) : t("rooms.system.formerMember"),
    name: props.body,
  });
});
</script>

<template>
  <div
    v-if="record"
    class="system-message-row system-message-row--call"
    :class="{ 'system-message-row--focused': focused }"
  >
    <NCard class="call-record" size="small">
      <div class="call-record-body">
        <NText class="call-record-icon" :type="record.tone" :depth="record.tone ? undefined : 2">
          <NIcon :size="18" aria-hidden="true">
            <component :is="record.icon" />
          </NIcon>
        </NText>
        <span class="call-record-copy">
          <NText class="system-message-text call-record-title" strong>{{ record.title }}</NText>
          <span class="call-record-meta">
            <template v-if="record.duration">
              <NText class="call-record-duration" depth="3">{{ record.duration }}</NText>
              <NText depth="3" aria-hidden="true">·</NText>
            </template>
            <NText class="system-message-time" depth="3">{{ time }}</NText>
          </span>
        </span>
      </div>
    </NCard>
  </div>
  <NFlex
    v-else
    class="system-message-row"
    :class="{ 'system-message-row--focused': focused }"
    justify="center"
    align="baseline"
    :size="[8, 0]"
  >
    <NText class="system-message-text" depth="3">{{ sentence }}</NText>
    <NText class="system-message-time" depth="3">{{ time }}</NText>
  </NFlex>
</template>

<style scoped>
.system-message-row {
  min-width: 0;
  margin-block: 8px;
  padding: 2px 8px;
  font-size: 12px;
  line-height: 1.4;
  text-align: center;
}

.system-message-text {
  min-width: 0;
  overflow-wrap: anywhere;
}

.system-message-time {
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

/* Starts where message text does: past the 32px avatar column and its 10px gap. */
.system-message-row--call {
  padding: 0 0 0 42px;
  text-align: start;
}

/* One fixed width keeps the icons of consecutive records in a single column. */
.call-record {
  width: min(20rem, 100%);
  border-radius: 10px;
}

.call-record-body {
  display: flex;
  align-items: center;
  gap: 12px;
}

.call-record-icon {
  display: grid;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  place-items: center;
  border-radius: 50%;
  background: color-mix(in srgb, currentColor 12%, transparent);
}

.call-record-copy {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}

.call-record-title {
  font-size: 14px;
  line-height: 1.35;
}

.call-record-meta {
  display: flex;
  gap: 6px;
  font-variant-numeric: tabular-nums;
}

.system-message-row--focused {
  border-radius: 8px;
  animation: system-focus-flash 5s ease-out;
}

@keyframes system-focus-flash {
  from {
    background-color: color-mix(in srgb, var(--primary-color) 42%, transparent);
  }
}
</style>
