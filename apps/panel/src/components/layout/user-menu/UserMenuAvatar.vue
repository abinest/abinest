<script setup lang="ts">
import { type PublicUser } from "@abinest/contracts";
import { NAvatar } from "naive-ui";
import { computed, ref, watch } from "vue";

import { authApi } from "@/api/auth.api";
import PresenceIndicator from "@/components/presence/PresenceIndicator.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";

const props = defineProps<{ user: PublicUser | null; size: number }>();

const failed = ref(false);

const src = computed(() => {
  const stamp = props.user?.avatarUpdatedAt;
  return stamp == null ? undefined : authApi.avatarUrl("thumb", stamp);
});

const person = computed(() => ({
  name: props.user?.name ?? null,
  email: props.user?.email ?? "",
}));

watch(src, () => {
  failed.value = false;
});

function onError(): void {
  failed.value = true;
}
</script>

<template>
  <PresenceIndicator :self-availability="user?.availability ?? 'AVAILABLE'" :size="9">
    <NAvatar
      v-if="src && !failed"
      round
      :size="size"
      :src="src"
      object-fit="cover"
      @error="onError"
    />
    <PersonAvatar v-else :person="person" :size="size" />
  </PresenceIndicator>
</template>
