<script setup lang="ts">
import { type CreateGroupRoomBody, derivedGroupName, type Person } from "@abinest/contracts";
import { SearchIcon } from "@lucide/vue";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { refDebounced } from "@vueuse/core";
import {
  type InputInst,
  NButton,
  NCheckbox,
  NFlex,
  NIcon,
  NInput,
  NModal,
  NScrollbar,
  NSkeleton,
  NSpin,
  NTag,
  NText,
  useMessage,
} from "naive-ui";
import { computed, nextTick, ref, useId, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import { peopleApi } from "@/api/people.api";
import { queryKeys } from "@/api/query-keys";
import { roomsApi } from "@/api/rooms.api";
import PresenceIndicator from "@/components/presence/PresenceIndicator.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useDirectoryQuery } from "@/composables/useDirectoryQuery";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { chatSuggestions, matchesPerson } from "@/lib/chat-suggestions";
import { personLabel } from "@/lib/person-label";
import { useAuthStore } from "@/stores/auth.store";

const emit = defineEmits<{ navigate: [] }>();

const MOD_KEY = /Mac|iPhone|iPad/i.test(navigator.userAgent) ? "⌘" : "Ctrl+";
const MINIMUM_GROUP_PEOPLE = 2;
const MINIMUM_SEARCH_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 200;

const show = defineModel<boolean>("show", { required: true });

const { t } = useI18n();
const router = useRouter();
const message = useMessage();
const queryClient = useQueryClient();
const auth = useAuthStore();
const { messageFor } = useErrorMessage();
const directory = useDirectoryQuery(() => false);
const listId = useId();

const search = ref("");
const groupName = ref("");
const selected = ref<Person[]>([]);
const writeError = ref<string | null>(null);
const activeIndex = ref(0);
const searchField = ref<InputInst | null>(null);
const listEl = ref<HTMLElement | null>(null);

const term = computed(() => search.value.trim());
const debouncedTerm = refDebounced(term, SEARCH_DEBOUNCE_MS);
const searching = computed(() => term.value.length >= MINIMUM_SEARCH_LENGTH);

// The previous page stays visible while the next one loads; `stale` blocks keyboard picks on it.
const peopleQuery = useQuery({
  queryKey: computed(() => queryKeys.people.search(debouncedTerm.value)),
  queryFn: () => peopleApi.search(debouncedTerm.value),
  enabled: computed(
    () => show.value && searching.value && debouncedTerm.value.length >= MINIMUM_SEARCH_LENGTH,
  ),
  placeholderData: (previous) => previous,
  retry: false,
});

const suggestions = computed(() =>
  chatSuggestions(directory.data.value?.directRooms ?? [], auth.user?.id ?? ""),
);

const results = computed<Person[]>(() => {
  if (!searching.value) {
    return term.value
      ? suggestions.value.filter((person) => matchesPerson(person, term.value))
      : suggestions.value;
  }
  return (peopleQuery.data.value?.data ?? []).filter((person) => person.id !== auth.user?.id);
});

const stale = computed(
  () =>
    searching.value && (term.value !== debouncedTerm.value || peopleQuery.isPlaceholderData.value),
);
const failed = computed(() => searching.value && !stale.value && peopleQuery.isError.value);
const pending = computed(() => {
  if (!searching.value) {
    return directory.isPending.value;
  }
  return (
    !failed.value && results.value.length === 0 && (stale.value || peopleQuery.isPending.value)
  );
});

const emptyText = computed(() => {
  if (searching.value) {
    return t("people.searchEmpty");
  }
  return term.value ? t("people.searchHint") : t("newChat.noSuggestions");
});

const grouping = computed(() => selected.value.length > 0);
const canCreateGroup = computed(() => selected.value.length >= MINIMUM_GROUP_PEOPLE);
const selectedIds = computed(() => new Set(selected.value.map((person) => person.id)));
const groupNamePlaceholder = computed(() => derivedGroupName(selected.value, auth.user?.id ?? ""));

const openChat = useMutation({
  mutationFn: (userId: string) => roomsApi.openPrivate(userId),
  onSuccess: async (room) => {
    show.value = false;
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
    await queryClient.invalidateQueries({ queryKey: queryKeys.rooms.detail(room.id) });
    message.success(t("directory.privateOpened"));
    emit("navigate");
    await router.push({ name: "rooms", params: { roomId: room.id } });
  },
  onError: (error: unknown) => {
    writeError.value = messageFor(error);
  },
});

const createGroup = useMutation({
  mutationFn: (body: CreateGroupRoomBody) => roomsApi.createGroup(body),
  onSuccess: async (room) => {
    show.value = false;
    queryClient.setQueryData(queryKeys.rooms.detail(room.id), room);
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
    message.success(t("groups.created"));
    emit("navigate");
    await router.push({ name: "rooms", params: { roomId: room.id } });
  },
  onError: (error: unknown) => {
    writeError.value = messageFor(error);
  },
});

const busy = computed(() => openChat.isPending.value || createGroup.isPending.value);
const openingId = computed(() =>
  openChat.isPending.value ? (openChat.variables.value ?? null) : null,
);
const activeOptionId = computed(() =>
  !pending.value && !failed.value && results.value[activeIndex.value]
    ? optionId(activeIndex.value)
    : undefined,
);

watch(show, (open) => {
  if (open) {
    search.value = "";
    groupName.value = "";
    selected.value = [];
    writeError.value = null;
    activeIndex.value = 0;
  }
});

watch([term, () => peopleQuery.data.value], () => {
  activeIndex.value = 0;
});

watch(activeIndex, async () => {
  await nextTick();
  listEl.value
    ?.querySelector<HTMLElement>("[aria-selected='true']")
    ?.scrollIntoView({ block: "nearest" });
});

function optionId(index: number): string {
  return `${listId}-option-${index}`;
}

function focusSearch(): void {
  searchField.value?.focus();
}

function toggle(person: Person): void {
  if (busy.value) {
    return;
  }
  writeError.value = null;
  selected.value = selectedIds.value.has(person.id)
    ? selected.value.filter((entry) => entry.id !== person.id)
    : [...selected.value, person];
}

function remove(id: string): void {
  selected.value = selected.value.filter((person) => person.id !== id);
}

function toggleAndContinue(person: Person): void {
  toggle(person);
  search.value = "";
  focusSearch();
}

function openWith(userId: string): void {
  if (busy.value) {
    return;
  }
  writeError.value = null;
  openChat.mutate(userId);
}

// Once a group is being collected, opening a chat from a row would discard the selection.
function activate(person: Person): void {
  if (grouping.value) {
    toggleAndContinue(person);
    return;
  }
  openWith(person.id);
}

function submitSelection(): void {
  const [first] = selected.value;
  if (!first || busy.value) {
    return;
  }
  if (!canCreateGroup.value) {
    openWith(first.id);
    return;
  }
  writeError.value = null;
  const name = groupName.value.trim();
  createGroup.mutate({
    userIds: selected.value.map((person) => person.id),
    ...(name ? { name } : {}),
  });
}

function move(delta: number): void {
  const count = results.value.length;
  if (count > 0) {
    activeIndex.value = (activeIndex.value + delta + count) % count;
  }
}

function onSearchKeydown(event: KeyboardEvent): void {
  if (event.isComposing) {
    return;
  }
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    move(event.key === "ArrowDown" ? 1 : -1);
    return;
  }
  if (event.key === "Backspace" && search.value === "") {
    const last = selected.value.at(-1);
    if (last && !busy.value) {
      remove(last.id);
    }
    return;
  }
  if (event.key !== "Enter") {
    return;
  }
  event.preventDefault();
  if (event.metaKey || event.ctrlKey) {
    submitSelection();
    return;
  }
  const person = results.value[activeIndex.value];
  if (!person || stale.value || failed.value) {
    return;
  }
  if (event.shiftKey) {
    toggleAndContinue(person);
    return;
  }
  activate(person);
}

function onGroupNameKeydown(event: KeyboardEvent): void {
  if (event.key === "Enter" && !event.isComposing) {
    event.preventDefault();
    submitSelection();
  }
}

function onUpdateShow(value: boolean): void {
  if (!busy.value) {
    show.value = value;
  }
}

function retry(): void {
  void peopleQuery.refetch();
}
</script>

<template>
  <NModal
    :show="show"
    preset="card"
    size="small"
    class="new-chat-modal"
    :title="t('directory.addDirect')"
    :auto-focus="false"
    :closable="!busy"
    :close-on-esc="!busy"
    :mask-closable="!busy"
    @update:show="onUpdateShow"
    @after-enter="focusSearch"
  >
    <NFlex vertical :size="10">
      <NFlex
        v-if="grouping"
        :size="6"
        class="new-chat-selected"
        role="group"
        :aria-label="t('newChat.selected')"
      >
        <NTag
          v-for="person in selected"
          :key="person.id"
          round
          closable
          :disabled="busy"
          :aria-label="t('people.removeSelected', { name: personLabel(person) })"
          @close="remove(person.id)"
        >
          <template #avatar>
            <PersonAvatar :person="person" :size="22" />
          </template>
          {{ personLabel(person) }}
        </NTag>
      </NFlex>

      <NInput
        ref="searchField"
        v-model:value="search"
        size="large"
        clearable
        class="new-chat-search"
        :placeholder="t('people.searchPlaceholder')"
        :disabled="busy"
        :input-props="{
          role: 'combobox',
          'aria-label': t('people.searchPlaceholder'),
          'aria-expanded': activeOptionId !== undefined,
          'aria-controls': listId,
          'aria-activedescendant': activeOptionId,
          'aria-autocomplete': 'list',
        }"
        @keydown="onSearchKeydown"
      >
        <template #prefix>
          <NIcon :size="16" :depth="3" :component="SearchIcon" />
        </template>
      </NInput>

      <div ref="listEl" class="new-chat-body" :aria-busy="pending || stale">
        <NFlex v-if="pending" vertical :size="14" class="new-chat-pending">
          <NFlex v-for="n in 4" :key="n" align="center" :size="10" :wrap="false">
            <NSkeleton circle :width="32" :height="32" />
            <NFlex vertical :size="6" class="new-chat-copy">
              <NSkeleton text class="new-chat-skeleton-name" />
              <NSkeleton text class="new-chat-skeleton-email" />
            </NFlex>
          </NFlex>
        </NFlex>

        <NFlex
          v-else-if="failed"
          vertical
          align="center"
          justify="center"
          :size="10"
          class="new-chat-state"
        >
          <NText type="error">{{ messageFor(peopleQuery.error.value) }}</NText>
          <NButton size="small" secondary @click="retry">{{ t("people.searchRetry") }}</NButton>
        </NFlex>

        <NFlex
          v-else-if="results.length === 0"
          align="center"
          justify="center"
          class="new-chat-state"
        >
          <NText depth="3">{{ emptyText }}</NText>
        </NFlex>

        <NScrollbar v-else class="new-chat-scroll">
          <NText depth="3" class="new-chat-heading">
            {{ searching ? t("newChat.results") : t("newChat.suggested") }}
          </NText>
          <div :id="listId" role="listbox" :aria-label="t('people.searchPlaceholder')">
            <div
              v-for="(person, index) in results"
              :key="person.id"
              role="presentation"
              class="new-chat-row"
              :class="{ 'new-chat-row--active': activeIndex === index }"
              @mouseenter="activeIndex = index"
              @focusin="activeIndex = index"
            >
              <NButton
                :id="optionId(index)"
                text
                role="option"
                class="new-chat-person"
                :focusable="false"
                :aria-selected="activeIndex === index"
                :disabled="busy"
                @click="activate(person)"
              >
                <NFlex align="center" :size="10" :wrap="false" class="new-chat-person-inner">
                  <PresenceIndicator :user-id="person.id">
                    <PersonAvatar :person="person" :size="32" />
                  </PresenceIndicator>
                  <NFlex vertical :size="0" align="start" class="new-chat-copy">
                    <span class="new-chat-name">{{ personLabel(person) }}</span>
                    <NText depth="3" class="new-chat-email">{{ person.email }}</NText>
                  </NFlex>
                  <NSpin v-if="openingId === person.id" :size="14" />
                </NFlex>
              </NButton>
              <NCheckbox
                class="new-chat-check"
                :checked="selectedIds.has(person.id)"
                :disabled="busy"
                :aria-label="t('newChat.toggle', { name: personLabel(person) })"
                @update:checked="toggle(person)"
              />
            </div>
          </div>
        </NScrollbar>
      </div>
    </NFlex>

    <template #footer>
      <NFlex vertical :size="8">
        <NText v-if="writeError" type="error" role="alert">{{ writeError }}</NText>

        <template v-if="grouping">
          <NInput
            v-if="canCreateGroup"
            v-model:value="groupName"
            class="new-chat-group-name"
            :maxlength="120"
            :placeholder="groupNamePlaceholder"
            :input-props="{ 'aria-label': t('groups.nameLabel') }"
            :disabled="busy"
            @keydown="onGroupNameKeydown"
          >
            <template #prefix>
              <NText depth="3">{{ t("groups.nameLabel") }}</NText>
            </template>
          </NInput>
          <NFlex justify="space-between" align="center" :size="12" :wrap="false">
            <NText depth="3" class="new-chat-note" aria-live="polite">
              {{ canCreateGroup ? "" : t("newChat.oneSelected") }}
            </NText>
            <NButton
              type="primary"
              class="new-chat-submit"
              :loading="busy"
              :disabled="busy"
              @click="submitSelection"
            >
              {{ canCreateGroup ? t("groups.create") : t("newChat.openChat") }}
            </NButton>
          </NFlex>
        </template>

        <NText v-else depth="3" class="new-chat-note">{{ t("newChat.groupHint") }}</NText>

        <NFlex :size="14" class="new-chat-keys" aria-hidden="true">
          <NFlex align="center" :size="4">
            <NTag size="small" :bordered="false">↑↓</NTag>
            <NText depth="3">{{ t("newChat.moveHint") }}</NText>
          </NFlex>
          <NFlex align="center" :size="4">
            <NTag size="small" :bordered="false">↵</NTag>
            <NText depth="3">
              {{ grouping ? t("newChat.toggleHint") : t("newChat.openHint") }}
            </NText>
          </NFlex>
          <NFlex v-if="grouping" align="center" :size="4">
            <NTag size="small" :bordered="false">{{ MOD_KEY }}↵</NTag>
            <NText depth="3">
              {{ canCreateGroup ? t("groups.create") : t("newChat.openChat") }}
            </NText>
          </NFlex>
          <NFlex v-else align="center" :size="4">
            <NTag size="small" :bordered="false">⇧↵</NTag>
            <NText depth="3">{{ t("newChat.groupKeyHint") }}</NText>
          </NFlex>
        </NFlex>
      </NFlex>
    </template>
  </NModal>
</template>

<style scoped>
:global(.new-chat-modal) {
  width: min(480px, calc(100vw - 24px));
}

.new-chat-selected {
  max-height: 76px;
  overflow-y: auto;
}

/* A fixed height keeps the centred dialog from jumping as results change. */
.new-chat-body {
  height: min(344px, 42vh);
}

.new-chat-scroll {
  max-height: 100%;
}

.new-chat-state {
  height: 100%;
  padding-inline: 24px;
  text-align: center;
}

.new-chat-pending {
  padding: 10px 8px;
}

.new-chat-heading {
  display: block;
  padding: 0 8px 4px;
  font-size: 12px;
}

.new-chat-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-inline-end: 10px;
  border-radius: 8px;
}

.new-chat-row--active {
  background: color-mix(in srgb, var(--primary-color) 12%, transparent);
}

.new-chat-person {
  flex: 1;
  justify-content: flex-start;
  min-width: 0;
  min-height: 48px;
  padding: 6px 8px;
  text-align: start;
}

.new-chat-person-inner {
  width: 100%;
  min-width: 0;
}

.new-chat-person :deep(.n-button__content),
.new-chat-copy {
  flex: 1;
  min-width: 0;
}

.new-chat-name,
.new-chat-email {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.3;
  white-space: nowrap;
}

.new-chat-name {
  font-weight: 600;
}

.new-chat-email,
.new-chat-note {
  font-size: 12px;
}

.new-chat-skeleton-name {
  width: 45%;
}

.new-chat-skeleton-email {
  width: 65%;
}

.new-chat-keys {
  font-size: 12px;
}

@media (pointer: coarse) {
  .new-chat-keys {
    display: none !important;
  }
}
</style>
