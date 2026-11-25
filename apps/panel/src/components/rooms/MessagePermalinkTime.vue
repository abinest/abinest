<script setup lang="ts">
import { NText, useMessage } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

const props = defineProps<{
  roomId: string;
  messageId: string;
  label: string;
}>();

const { t } = useI18n();
const router = useRouter();
const toast = useMessage();

const href = computed(
  () =>
    router.resolve({
      name: "room-message",
      params: { roomId: props.roomId, messageId: props.messageId },
    }).href,
);

const absoluteUrl = computed(() => new URL(href.value, globalThis.location.origin).href);

async function copyPermalink(): Promise<void> {
  try {
    await navigator.clipboard.writeText(absoluteUrl.value);
    toast.success(t("rooms.permalinkCopied"));
  } catch {
    toast.error(t("errors.unknown"));
  }
}
</script>

<template>
  <NText class="message-time" depth="3">
    <a class="message-time-link" :href="href" @click.prevent.stop="copyPermalink">{{ label }}</a>
  </NText>
</template>

<style scoped>
.message-time-link {
  color: inherit;
  text-decoration: none;
}

.message-time-link:hover {
  text-decoration: underline;
}
</style>
