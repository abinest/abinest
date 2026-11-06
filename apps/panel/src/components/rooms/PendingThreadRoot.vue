<script setup lang="ts">
import { NCard, NFlex, NText } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import PersonHotspot from "@/components/person/PersonHotspot.vue";
import PresenceIndicator from "@/components/presence/PresenceIndicator.vue";
import { formatMessageTime } from "@/components/rooms/format-message-time";
import MessageAttachments from "@/components/rooms/MessageAttachments.vue";
import MessageBody from "@/components/rooms/MessageBody.vue";
import MessageDeliveryMark from "@/components/rooms/MessageDeliveryMark.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { type OutboxItem } from "@/stores/outbox.store";

const props = defineProps<{ item: OutboxItem }>();

const emit = defineEmits<{ retry: [] }>();

const { locale } = useI18n();

const delivery = computed(() => (props.item.status === "failed" ? "failed" : "loading"));
const postedAt = computed(() => formatMessageTime(props.item.enqueuedAt, locale.value));

function authorLabel(author: { name: string | null; email: string }): string {
  const name = author.name?.trim() ?? "";
  return name.length > 0 ? name : author.email;
}
</script>

<template>
  <NCard size="small">
    <NFlex vertical :size="8">
      <NFlex align="center" :size="10" :wrap="false">
        <PersonHotspot :person="item.author">
          <PresenceIndicator :user-id="item.author.id">
            <PersonAvatar :person="item.author" />
          </PresenceIndicator>
        </PersonHotspot>
        <NFlex class="pending-thread-author" justify="space-between" align="baseline" :wrap="false">
          <PersonHotspot :person="item.author">
            <NText strong>{{ authorLabel(item.author) }}</NText>
          </PersonHotspot>
          <NFlex align="center" :size="6" :wrap="false">
            <NText depth="3">{{ postedAt }}</NText>
            <MessageDeliveryMark
              :status="delivery"
              :error-code="item.errorCode"
              @retry="emit('retry')"
            />
          </NFlex>
        </NFlex>
      </NFlex>
      <NText strong>{{ item.title }}</NText>
      <MessageBody v-if="item.body.trim().length > 0" :body="item.body" :mentions="[]" />
      <MessageAttachments :message-id="null" :files="item.files" />
    </NFlex>
  </NCard>
</template>

<style scoped>
.pending-thread-author {
  flex: 1;
  min-width: 0;
}
</style>
