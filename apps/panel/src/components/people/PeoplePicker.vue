<script setup lang="ts">
import { type Person } from "@abinest/contracts";
import { useQuery } from "@tanstack/vue-query";
import { NButton, NFlex, NInput, NSpin, NTag, NText } from "naive-ui";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import { peopleApi } from "@/api/people.api";
import { queryKeys } from "@/api/query-keys";
import PresenceIndicator from "@/components/presence/PresenceIndicator.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { personLabel } from "@/lib/person-label";

const props = withDefaults(
  defineProps<{
    selected?: Person[];
    excludeIds?: string[];
    busyId?: string | null;
    disabled?: boolean;
  }>(),
  { selected: () => [], excludeIds: () => [], busyId: null, disabled: false },
);

const emit = defineEmits<{ select: [person: Person]; remove: [id: string] }>();

const { t } = useI18n();
const { messageFor } = useErrorMessage();

const search = ref("");
const term = computed(() => search.value.trim());
const canSearch = computed(() => term.value.length >= 2);

// Keyed by term, so a late response for an older value can never replace the current one.
const query = useQuery({
  queryKey: computed(() => queryKeys.people.search(term.value)),
  queryFn: () => peopleApi.search(term.value),
  enabled: canSearch,
  retry: false,
});

const results = computed(() => {
  const hidden = new Set([...props.excludeIds, ...props.selected.map((person) => person.id)]);
  return (query.data.value?.data ?? []).filter((person) => !hidden.has(person.id));
});

function onSelect(person: Person): void {
  emit("select", person);
}

function retry(): void {
  void query.refetch();
}
</script>

<template>
  <NFlex vertical :size="8" class="people-picker">
    <NFlex v-if="selected.length > 0" :size="6" class="people-picker-selected">
      <NTag
        v-for="person in selected"
        :key="person.id"
        round
        closable
        :disabled="disabled"
        :aria-label="t('people.removeSelected', { name: personLabel(person) })"
        @close="emit('remove', person.id)"
      >
        {{ personLabel(person) }}
      </NTag>
    </NFlex>
    <NInput
      v-model:value="search"
      size="small"
      clearable
      :placeholder="t('people.searchPlaceholder')"
      :input-props="{ 'aria-label': t('people.searchPlaceholder') }"
      :disabled="disabled"
    />
    <NText v-if="!canSearch" depth="3">{{ t("people.searchHint") }}</NText>
    <NSpin v-else-if="query.isFetching.value && !query.data.value" :size="18" />
    <NFlex v-else-if="query.isError.value" vertical :size="6">
      <NText type="error">{{ messageFor(query.error.value) }}</NText>
      <NButton size="tiny" secondary @click="retry">{{ t("people.searchRetry") }}</NButton>
    </NFlex>
    <NText v-else-if="results.length === 0" depth="3">{{ t("people.searchEmpty") }}</NText>
    <NFlex v-else vertical :size="4" :wrap="false" class="people-picker-results">
      <NButton
        v-for="person in results"
        :key="person.id"
        quaternary
        block
        size="small"
        class="people-picker-result"
        :disabled="disabled || busyId !== null"
        :loading="busyId === person.id"
        @click="onSelect(person)"
      >
        <NFlex align="center" :size="8" :wrap="false">
          <PresenceIndicator :user-id="person.id">
            <PersonAvatar :person="person" :size="24" />
          </PresenceIndicator>
          <NFlex vertical :size="0" align="start">
            <span>{{ personLabel(person) }}</span>
            <NText depth="3" class="people-picker-email">{{ person.email }}</NText>
          </NFlex>
        </NFlex>
      </NButton>
    </NFlex>
  </NFlex>
</template>

<style scoped>
.people-picker-results {
  max-height: 280px;
  overflow-y: auto;
}

.people-picker-result {
  flex-shrink: 0;
  justify-content: flex-start;
  height: auto;
  padding-block: 6px;
}

.people-picker-email {
  font-size: 12px;
}
</style>
