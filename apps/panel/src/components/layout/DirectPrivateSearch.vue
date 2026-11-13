<script setup lang="ts">
import { type PrivateUserSearchItem } from "@abinest/contracts";
import { PlusIcon } from "@lucide/vue";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { NButton, NFlex, NIcon, NInput, NPopover, NSpin, NText, useMessage } from "naive-ui";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import { queryKeys } from "@/api/query-keys";
import { roomsApi } from "@/api/rooms.api";
import PresenceIndicator from "@/components/presence/PresenceIndicator.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";

const emit = defineEmits<{ navigate: [] }>();

const { t } = useI18n();
const router = useRouter();
const message = useMessage();
const queryClient = useQueryClient();
const { messageFor } = useErrorMessage();

const open = ref(false);
const search = ref("");
const results = ref<PrivateUserSearchItem[]>([]);
const pending = ref(false);
const searchError = ref<string | null>(null);
const requestToken = ref(0);

const trimmed = computed(() => search.value.trim());
const canSearch = computed(() => trimmed.value.length >= 2);

watch(open, (value) => {
  if (value) {
    return;
  }
  search.value = "";
  results.value = [];
  searchError.value = null;
  pending.value = false;
  requestToken.value += 1;
});

watch(trimmed, (value) => {
  if (!open.value) {
    return;
  }
  if (value.length < 2) {
    requestToken.value += 1;
    pending.value = false;
    results.value = [];
    searchError.value = null;
    return;
  }
  void runSearch(value);
});

async function runSearch(value: string): Promise<void> {
  const token = ++requestToken.value;
  pending.value = true;
  searchError.value = null;
  try {
    const response = await roomsApi.searchPrivateUsers(value);
    if (token !== requestToken.value) {
      return;
    }
    results.value = response.data;
  } catch (error) {
    if (token !== requestToken.value) {
      return;
    }
    results.value = [];
    searchError.value = messageFor(error);
  } finally {
    if (token === requestToken.value) {
      pending.value = false;
    }
  }
}

const openMutation = useMutation({
  mutationFn: (userId: string) => roomsApi.openPrivate(userId),
  onSuccess: async (room) => {
    open.value = false;
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
    await queryClient.invalidateQueries({ queryKey: queryKeys.rooms.detail(room.id) });
    message.success(t("directory.privateOpened"));
    emit("navigate");
    await router.push({ name: "rooms", params: { roomId: room.id } });
  },
  onError: (error: unknown) => {
    message.error(messageFor(error));
  },
});

function personLabel(item: PrivateUserSearchItem): string {
  const name = item.user.name?.trim() ?? "";
  if (name.length > 0) {
    return name;
  }
  return item.user.email;
}

function onSelect(item: PrivateUserSearchItem): void {
  if (openMutation.isPending.value) {
    return;
  }
  openMutation.mutate(item.user.id);
}

function retrySearch(): void {
  if (!canSearch.value) {
    return;
  }
  void runSearch(trimmed.value);
}
</script>

<template>
  <NPopover v-model:show="open" trigger="click" placement="bottom-start" :width="320">
    <template #trigger>
      <NButton
        quaternary
        circle
        size="tiny"
        :title="t('directory.addPrivate')"
        :aria-label="t('directory.addPrivate')"
      >
        <template #icon>
          <NIcon :size="14" :component="PlusIcon" />
        </template>
      </NButton>
    </template>
    <NFlex vertical :size="8" class="direct-private-search">
      <NInput
        v-model:value="search"
        size="small"
        clearable
        :placeholder="t('directory.privateSearchPlaceholder')"
        :disabled="openMutation.isPending.value"
      />
      <NText v-if="!canSearch" depth="3">{{ t("directory.privateSearchHint") }}</NText>
      <NSpin v-else-if="pending" :size="18" />
      <NFlex v-else-if="searchError" vertical :size="6">
        <NText type="error">{{ searchError }}</NText>
        <NButton size="tiny" secondary @click="retrySearch">
          {{ t("directory.privateSearchRetry") }}
        </NButton>
      </NFlex>
      <NText v-else-if="results.length === 0" depth="3">
        {{ t("directory.privateSearchEmpty") }}
      </NText>
      <NFlex v-else vertical :size="4">
        <NButton
          v-for="item in results"
          :key="item.user.id"
          quaternary
          block
          size="small"
          class="direct-private-result"
          :disabled="openMutation.isPending.value"
          :loading="openMutation.isPending.value && openMutation.variables.value === item.user.id"
          @click="onSelect(item)"
        >
          <NFlex align="center" :size="8" :wrap="false">
            <PresenceIndicator :user-id="item.user.id">
              <PersonAvatar :person="item.user" :size="24" />
            </PresenceIndicator>
            <NFlex vertical :size="0" align="start">
              <span>{{ personLabel(item) }}</span>
              <NText depth="3" class="direct-private-email">{{ item.user.email }}</NText>
            </NFlex>
          </NFlex>
        </NButton>
      </NFlex>
    </NFlex>
  </NPopover>
</template>

<style scoped>
.direct-private-search {
  padding: 4px;
}

.direct-private-result {
  justify-content: flex-start;
  height: auto;
  padding-block: 6px;
}

.direct-private-email {
  font-size: 12px;
}
</style>
