<script setup lang="ts">
import { type MessageAuthor, type MessageSystemEvent } from "@abinest/contracts";
import { NFlex, NText } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { personLabel } from "@/lib/person-label";

const props = withDefaults(
  defineProps<{
    event: MessageSystemEvent;
    actor: Pick<MessageAuthor, "name" | "email">;
    subject: Pick<MessageAuthor, "name" | "email"> | null;
    body: string;
    time: string;
    focused?: boolean;
  }>(),
  { focused: false },
);

const { t } = useI18n();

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
  <NFlex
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
