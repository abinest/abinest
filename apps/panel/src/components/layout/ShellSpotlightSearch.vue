<script setup lang="ts">
import {
  SEARCH_DEFAULT_GROUP_LIMIT,
  SEARCH_MIN_QUERY_LENGTH,
  type SearchFileItem,
  type SearchMessageItem,
  type SearchPersonItem,
  type SearchRoomItem,
} from "@abinest/contracts";
import {
  ArchiveIcon,
  FileIcon,
  HashIcon,
  MessageSquareIcon,
  MessagesSquareIcon,
  SearchIcon,
  UserIcon,
  UsersIcon,
} from "@lucide/vue";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { useDebounceFn } from "@vueuse/core";
import {
  NButton,
  NEmpty,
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
  type InputInst,
} from "naive-ui";
import { computed, nextTick, ref, watch, type Component } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import { queryKeys } from "@/api/query-keys";
import { roomsApi } from "@/api/rooms.api";
import { searchApi } from "@/api/search.api";
import PersonHotspot from "@/components/person/PersonHotspot.vue";
import PresenceIndicator from "@/components/presence/PresenceIndicator.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useShellSearch } from "@/composables/useShellSearch";
import {
  filePermalink,
  fileSecondLine,
  spotlightKeyboardRows,
  type SpotlightRow,
} from "@/lib/spotlight-rows";

const { t } = useI18n();
const router = useRouter();
const message = useMessage();
const queryClient = useQueryClient();
const { messageFor } = useErrorMessage();
const { open: searchOpen } = useShellSearch();

const searchText = ref("");
const debouncedQ = ref("");
const searchField = ref<InputInst | null>(null);
const listEl = ref<HTMLElement | null>(null);
const activeIndex = ref(0);

/** Accumulated group pages — always seeded from the single grouped response. */
const people = ref<SearchPersonItem[]>([]);
const rooms = ref<SearchRoomItem[]>([]);
const messages = ref<SearchMessageItem[]>([]);
const files = ref<SearchFileItem[]>([]);
const peopleNextCursor = ref<string | null>(null);
const roomsNextCursor = ref<string | null>(null);
const messagesNextCursor = ref<string | null>(null);
const filesNextCursor = ref<string | null>(null);
const loadingMorePeople = ref(false);
const loadingMoreRooms = ref(false);
const loadingMoreMessages = ref(false);
const loadingMoreFiles = ref(false);

const trimmed = computed(() => searchText.value.trim());
const canSearch = computed(() => debouncedQ.value.length >= SEARCH_MIN_QUERY_LENGTH);
const modKey = computed(() =>
  /Mac|iPhone|iPad/i.test(navigator.platform) || /Mac OS X/i.test(navigator.userAgent)
    ? "⌘"
    : "Ctrl",
);

const applyDebouncedQ = useDebounceFn((value: string) => {
  debouncedQ.value = value.trim();
}, 200);

watch(searchText, (value) => {
  void applyDebouncedQ(value);
});

function resetGroups(): void {
  people.value = [];
  rooms.value = [];
  messages.value = [];
  files.value = [];
  peopleNextCursor.value = null;
  roomsNextCursor.value = null;
  messagesNextCursor.value = null;
  filesNextCursor.value = null;
  activeIndex.value = 0;
}

watch(searchOpen, (isOpen) => {
  if (isOpen) {
    focusSearch();
    return;
  }
  searchText.value = "";
  debouncedQ.value = "";
  resetGroups();
});

watch(debouncedQ, () => {
  resetGroups();
});

const searchQuery = useQuery({
  queryKey: computed(() => queryKeys.search.grouped(debouncedQ.value)),
  enabled: computed(() => searchOpen.value && canSearch.value),
  queryFn: () =>
    searchApi.search({
      q: debouncedQ.value,
      peopleLimit: SEARCH_DEFAULT_GROUP_LIMIT,
      roomsLimit: SEARCH_DEFAULT_GROUP_LIMIT,
      messagesLimit: SEARCH_DEFAULT_GROUP_LIMIT,
      filesLimit: SEARCH_DEFAULT_GROUP_LIMIT,
    }),
});

watch(
  () => searchQuery.data.value,
  (data) => {
    if (!data) {
      return;
    }
    people.value = data.people.items;
    rooms.value = data.rooms.items;
    messages.value = data.messages.items;
    files.value = data.files.items;
    peopleNextCursor.value = data.people.nextCursor;
    roomsNextCursor.value = data.rooms.nextCursor;
    messagesNextCursor.value = data.messages.nextCursor;
    filesNextCursor.value = data.files.nextCursor;
  },
);

const rows = computed<SpotlightRow[]>(() =>
  spotlightKeyboardRows({
    people: people.value,
    rooms: rooms.value,
    messages: messages.value,
    files: files.value,
  }),
);

const peopleOffset = computed(() => people.value.length);
const roomsOffset = computed(() => people.value.length + rooms.value.length);
const messagesOffset = computed(
  () => people.value.length + rooms.value.length + messages.value.length,
);

const pending = computed(() => canSearch.value && searchQuery.isPending.value);
const hasError = computed(() => searchQuery.isError.value);
const isEmpty = computed(
  () => canSearch.value && !pending.value && !hasError.value && rows.value.length === 0,
);
const showResults = computed(
  () => canSearch.value && !pending.value && !hasError.value && rows.value.length > 0,
);

watch(rows, (next) => {
  if (activeIndex.value >= next.length) {
    activeIndex.value = Math.max(0, next.length - 1);
  }
});

watch(activeIndex, async () => {
  await nextTick();
  const active = listEl.value?.querySelector<HTMLElement>("[data-spotlight-active='true']");
  active?.scrollIntoView({ block: "nearest" });
});

const openPrivateMutation = useMutation({
  mutationFn: (userId: string) => roomsApi.openPrivate(userId),
  onSuccess: async (room) => {
    searchOpen.value = false;
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
    await queryClient.invalidateQueries({ queryKey: queryKeys.rooms.detail(room.id) });
    message.success(t("directory.privateOpened"));
    await router.push({ name: "rooms", params: { roomId: room.id } });
  },
  onError: (error: unknown) => {
    message.error(messageFor(error));
  },
});

const openingUserId = computed(() =>
  openPrivateMutation.isPending.value ? (openPrivateMutation.variables.value ?? null) : null,
);

async function restorePrivateInBackground(userId: string): Promise<void> {
  try {
    const room = await roomsApi.openPrivate(userId);
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
    await queryClient.invalidateQueries({ queryKey: queryKeys.rooms.detail(room.id) });
  } catch (error) {
    message.error(messageFor(error));
  }
}

async function unhideGroupInBackground(roomId: string): Promise<void> {
  try {
    await roomsApi.markHidden(roomId, { hidden: false });
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
    await queryClient.invalidateQueries({ queryKey: queryKeys.rooms.detail(roomId) });
  } catch (error) {
    message.error(messageFor(error));
  }
}

async function loadMorePeople(): Promise<void> {
  const cursor = peopleNextCursor.value;
  if (!cursor || loadingMorePeople.value) {
    return;
  }
  loadingMorePeople.value = true;
  try {
    const page = await searchApi.search({
      q: debouncedQ.value,
      peopleLimit: SEARCH_DEFAULT_GROUP_LIMIT,
      roomsLimit: 0,
      messagesLimit: 0,
      filesLimit: 0,
      peopleCursor: cursor,
    });
    people.value = [...people.value, ...page.people.items];
    peopleNextCursor.value = page.people.nextCursor;
  } catch (error) {
    message.error(messageFor(error));
  } finally {
    loadingMorePeople.value = false;
  }
}

async function loadMoreRooms(): Promise<void> {
  const cursor = roomsNextCursor.value;
  if (!cursor || loadingMoreRooms.value) {
    return;
  }
  loadingMoreRooms.value = true;
  try {
    const page = await searchApi.search({
      q: debouncedQ.value,
      peopleLimit: 0,
      roomsLimit: SEARCH_DEFAULT_GROUP_LIMIT,
      messagesLimit: 0,
      filesLimit: 0,
      roomsCursor: cursor,
    });
    rooms.value = [...rooms.value, ...page.rooms.items];
    roomsNextCursor.value = page.rooms.nextCursor;
  } catch (error) {
    message.error(messageFor(error));
  } finally {
    loadingMoreRooms.value = false;
  }
}

async function loadMoreMessages(): Promise<void> {
  const cursor = messagesNextCursor.value;
  if (!cursor || loadingMoreMessages.value) {
    return;
  }
  loadingMoreMessages.value = true;
  try {
    const page = await searchApi.search({
      q: debouncedQ.value,
      peopleLimit: 0,
      roomsLimit: 0,
      messagesLimit: SEARCH_DEFAULT_GROUP_LIMIT,
      filesLimit: 0,
      messagesCursor: cursor,
    });
    messages.value = [...messages.value, ...page.messages.items];
    messagesNextCursor.value = page.messages.nextCursor;
  } catch (error) {
    message.error(messageFor(error));
  } finally {
    loadingMoreMessages.value = false;
  }
}

async function loadMoreFiles(): Promise<void> {
  const cursor = filesNextCursor.value;
  if (!cursor || loadingMoreFiles.value) {
    return;
  }
  loadingMoreFiles.value = true;
  try {
    const page = await searchApi.search({
      q: debouncedQ.value,
      peopleLimit: 0,
      roomsLimit: 0,
      messagesLimit: 0,
      filesLimit: SEARCH_DEFAULT_GROUP_LIMIT,
      filesCursor: cursor,
    });
    files.value = [...files.value, ...page.files.items];
    filesNextCursor.value = page.files.nextCursor;
  } catch (error) {
    message.error(messageFor(error));
  } finally {
    loadingMoreFiles.value = false;
  }
}

function focusSearch(): void {
  void nextTick(() => {
    searchField.value?.focus();
  });
}

function personLabel(item: SearchPersonItem): string {
  const name = item.name?.trim() ?? "";
  return name.length > 0 ? name : item.email;
}

function roomKindIcon(kind: SearchRoomItem["kind"]): Component {
  if (kind === "ANNOUNCEMENT") {
    return MessagesSquareIcon;
  }
  if (kind === "GROUP") {
    return UsersIcon;
  }
  return HashIcon;
}

function roomKindLabel(kind: SearchRoomItem["kind"]): string {
  if (kind === "ANNOUNCEMENT") {
    return t("rooms.thread");
  }
  if (kind === "GROUP") {
    return t("rooms.group");
  }
  return t("rooms.chat");
}

function messageLabel(item: SearchMessageItem): string {
  const title = item.title?.trim() ?? "";
  if (title.length > 0) {
    return title;
  }
  return item.bodyPreview;
}

function messageMeta(item: SearchMessageItem): string {
  const name = item.author.name?.trim() ?? "";
  const author = name.length > 0 ? name : item.author.email;
  return `${item.room.name} · ${author}`;
}

function moveActive(delta: number): void {
  if (rows.value.length === 0) {
    return;
  }
  const next = activeIndex.value + delta;
  if (next < 0) {
    activeIndex.value = rows.value.length - 1;
    return;
  }
  if (next >= rows.value.length) {
    activeIndex.value = 0;
    return;
  }
  activeIndex.value = next;
}

function selectActive(): void {
  const row = rows.value[activeIndex.value];
  if (!row || openingUserId.value) {
    return;
  }
  void activateRow(row);
}

async function activateRow(row: SpotlightRow): Promise<void> {
  if (openingUserId.value) {
    return;
  }
  if (row.kind === "person") {
    if (row.item.privateRoomId) {
      searchOpen.value = false;
      await router.push({ name: "rooms", params: { roomId: row.item.privateRoomId } });
      void restorePrivateInBackground(row.item.id);
      return;
    }
    openPrivateMutation.mutate(row.item.id);
    return;
  }
  if (row.kind === "room") {
    searchOpen.value = false;
    await router.push({ name: "rooms", params: { roomId: row.item.id } });
    if (row.item.kind === "GROUP") {
      void unhideGroupInBackground(row.item.id);
    }
    return;
  }
  if (row.kind === "file") {
    searchOpen.value = false;
    await router.push(filePermalink(row.item));
    return;
  }
  searchOpen.value = false;
  await router.push({
    name: "room-message",
    params: { roomId: row.item.roomId, messageId: row.item.id },
  });
}

function onInputKeydown(event: KeyboardEvent): void {
  if (event.key === "ArrowDown") {
    event.preventDefault();
    moveActive(1);
    return;
  }
  if (event.key === "ArrowUp") {
    event.preventDefault();
    moveActive(-1);
    return;
  }
  if (event.key === "Enter") {
    event.preventDefault();
    selectActive();
  }
}

function retry(): void {
  void searchQuery.refetch();
}

function rowId(index: number): string {
  return `spotlight-row-${index}`;
}
</script>

<template>
  <NModal
    v-model:show="searchOpen"
    preset="card"
    :bordered="true"
    :closable="false"
    :auto-focus="false"
    :mask-closable="true"
    class="shell-spotlight"
    :style="{ width: 'min(580px, calc(100vw - 24px))' }"
    :content-style="{ padding: 0 }"
    :footer-style="{ padding: '8px 14px' }"
    @after-enter="focusSearch"
  >
    <template #header>
      <NInput
        ref="searchField"
        v-model:value="searchText"
        size="large"
        :placeholder="t('nav.searchPlaceholder')"
        :input-props="{
          role: 'combobox',
          'aria-expanded': showResults,
          'aria-controls': 'shell-spotlight-listbox',
          'aria-activedescendant': showResults ? rowId(activeIndex) : undefined,
          'aria-autocomplete': 'list',
        }"
        clearable
        @keydown="onInputKeydown"
      >
        <template #prefix>
          <NIcon :size="18" :component="SearchIcon" />
        </template>
        <template #suffix>
          <NTag size="small" :bordered="false">esc</NTag>
        </template>
      </NInput>
    </template>

    <div ref="listEl" class="shell-spotlight-body">
      <NFlex
        v-if="trimmed.length < SEARCH_MIN_QUERY_LENGTH"
        class="shell-spotlight-state"
        vertical
        align="center"
        justify="center"
        :size="10"
      >
        <NIcon :size="22" :depth="3" :component="SearchIcon" />
        <NText depth="3">{{ t("nav.searchHint") }}</NText>
      </NFlex>

      <NFlex
        v-else-if="pending"
        class="shell-spotlight-pending"
        vertical
        :size="10"
        aria-busy="true"
      >
        <NFlex v-for="n in 4" :key="n" align="center" :size="10">
          <NSkeleton circle :width="28" :height="28" />
          <NFlex vertical :size="6" class="shell-spotlight-skeleton-copy">
            <NSkeleton text :repeat="1" class="shell-spotlight-skeleton-wide" />
            <NSkeleton text :repeat="1" class="shell-spotlight-skeleton-narrow" />
          </NFlex>
        </NFlex>
      </NFlex>

      <NFlex
        v-else-if="hasError"
        class="shell-spotlight-state"
        vertical
        align="center"
        justify="center"
        :size="10"
      >
        <NText type="error">{{ messageFor(searchQuery.error.value) }}</NText>
        <NButton size="small" secondary @click="retry">{{ t("nav.searchRetry") }}</NButton>
      </NFlex>

      <NFlex
        v-else-if="isEmpty"
        class="shell-spotlight-state"
        vertical
        align="center"
        justify="center"
      >
        <NEmpty size="small" :description="t('nav.searchEmpty')" />
      </NFlex>

      <NScrollbar v-else-if="showResults" class="shell-spotlight-scroll">
        <div
          id="shell-spotlight-listbox"
          class="shell-spotlight-results"
          role="listbox"
          :aria-label="t('nav.search')"
        >
          <NFlex v-if="people.length > 0" vertical :size="4">
            <NFlex class="shell-spotlight-heading" align="center" :size="6">
              <NIcon :size="14" :component="UserIcon" />
              <NText depth="3">{{ t("nav.searchPeople") }}</NText>
              <NTag size="tiny" :bordered="false" round>{{ people.length }}</NTag>
            </NFlex>
            <NButton
              v-for="(item, index) in people"
              :id="rowId(index)"
              :key="item.id"
              quaternary
              block
              role="option"
              class="shell-spotlight-row"
              :class="{ 'shell-spotlight-row--active': activeIndex === index }"
              :data-spotlight-active="activeIndex === index ? 'true' : undefined"
              :aria-selected="activeIndex === index"
              :disabled="openingUserId !== null"
              :focusable="false"
              @mouseenter="activeIndex = index"
              @click="activateRow({ kind: 'person', item })"
            >
              <NFlex align="center" :size="10" :wrap="false" class="shell-spotlight-row-inner">
                <PersonHotspot
                  :person="{
                    id: item.id,
                    email: item.email,
                    name: item.name,
                    avatarUpdatedAt: item.avatarUpdatedAt,
                  }"
                >
                  <PresenceIndicator :user-id="item.id">
                    <PersonAvatar :person="item" :size="28" />
                  </PresenceIndicator>
                </PersonHotspot>
                <NFlex vertical :size="0" class="shell-spotlight-copy" align="start">
                  <NText class="shell-spotlight-title">{{ personLabel(item) }}</NText>
                  <NText depth="3" class="shell-spotlight-meta">{{ item.email }}</NText>
                </NFlex>
                <NSpin v-if="openingUserId === item.id" :size="14" />
                <NTag v-else-if="activeIndex === index" size="small" :bordered="false">↵</NTag>
              </NFlex>
            </NButton>
            <NButton
              v-if="peopleNextCursor"
              size="tiny"
              quaternary
              :loading="loadingMorePeople"
              @click="loadMorePeople"
            >
              {{ t("nav.searchLoadMore") }}
            </NButton>
          </NFlex>

          <NFlex v-if="rooms.length > 0" vertical :size="4">
            <NFlex class="shell-spotlight-heading" align="center" :size="6">
              <NIcon :size="14" :component="HashIcon" />
              <NText depth="3">{{ t("nav.searchRooms") }}</NText>
              <NTag size="tiny" :bordered="false" round>{{ rooms.length }}</NTag>
            </NFlex>
            <NButton
              v-for="(item, index) in rooms"
              :id="rowId(peopleOffset + index)"
              :key="item.id"
              quaternary
              block
              role="option"
              class="shell-spotlight-row"
              :class="{
                'shell-spotlight-row--active': activeIndex === peopleOffset + index,
              }"
              :data-spotlight-active="activeIndex === peopleOffset + index ? 'true' : undefined"
              :aria-selected="activeIndex === peopleOffset + index"
              :disabled="openingUserId !== null"
              :focusable="false"
              @mouseenter="activeIndex = peopleOffset + index"
              @click="activateRow({ kind: 'room', item })"
            >
              <NFlex align="center" :size="10" :wrap="false" class="shell-spotlight-row-inner">
                <NIcon
                  class="shell-spotlight-message-icon"
                  :size="15"
                  :component="roomKindIcon(item.kind)"
                  :aria-label="roomKindLabel(item.kind)"
                />
                <NFlex vertical :size="0" class="shell-spotlight-copy" align="start">
                  <NText class="shell-spotlight-title">{{ item.name }}</NText>
                  <NText depth="3" class="shell-spotlight-meta">{{
                    roomKindLabel(item.kind)
                  }}</NText>
                </NFlex>
                <NIcon
                  v-if="item.archivedAt"
                  class="shell-spotlight-archive-icon"
                  :size="14"
                  :component="ArchiveIcon"
                  :aria-label="t('rooms.archived')"
                />
                <NTag v-if="activeIndex === peopleOffset + index" size="small" :bordered="false">
                  ↵
                </NTag>
              </NFlex>
            </NButton>
            <NButton
              v-if="roomsNextCursor"
              size="tiny"
              quaternary
              :loading="loadingMoreRooms"
              @click="loadMoreRooms"
            >
              {{ t("nav.searchLoadMore") }}
            </NButton>
          </NFlex>

          <NFlex v-if="messages.length > 0" vertical :size="4">
            <NFlex class="shell-spotlight-heading" align="center" :size="6">
              <NIcon :size="14" :component="MessageSquareIcon" />
              <NText depth="3">{{ t("nav.searchMessages") }}</NText>
              <NTag size="tiny" :bordered="false" round>{{ messages.length }}</NTag>
            </NFlex>
            <NButton
              v-for="(item, index) in messages"
              :id="rowId(roomsOffset + index)"
              :key="item.id"
              quaternary
              block
              role="option"
              class="shell-spotlight-row"
              :class="{
                'shell-spotlight-row--active': activeIndex === roomsOffset + index,
              }"
              :data-spotlight-active="activeIndex === roomsOffset + index ? 'true' : undefined"
              :aria-selected="activeIndex === roomsOffset + index"
              :disabled="openingUserId !== null"
              :focusable="false"
              @mouseenter="activeIndex = roomsOffset + index"
              @click="activateRow({ kind: 'message', item })"
            >
              <NFlex align="center" :size="10" :wrap="false" class="shell-spotlight-row-inner">
                <NIcon
                  class="shell-spotlight-message-icon"
                  :size="15"
                  :component="MessageSquareIcon"
                />
                <NFlex vertical :size="0" class="shell-spotlight-copy" align="start">
                  <NText class="shell-spotlight-title">{{ messageLabel(item) }}</NText>
                  <NText depth="3" class="shell-spotlight-meta">{{ messageMeta(item) }}</NText>
                </NFlex>
                <NTag v-if="activeIndex === roomsOffset + index" size="small" :bordered="false">
                  ↵
                </NTag>
              </NFlex>
            </NButton>
            <NButton
              v-if="messagesNextCursor"
              size="tiny"
              quaternary
              :loading="loadingMoreMessages"
              @click="loadMoreMessages"
            >
              {{ t("nav.searchLoadMore") }}
            </NButton>
          </NFlex>

          <NFlex v-if="files.length > 0" vertical :size="4">
            <NFlex class="shell-spotlight-heading" align="center" :size="6">
              <NIcon :size="14" :component="FileIcon" />
              <NText depth="3">{{ t("nav.searchFiles") }}</NText>
              <NTag size="tiny" :bordered="false" round>{{ files.length }}</NTag>
            </NFlex>
            <NButton
              v-for="(item, index) in files"
              :id="rowId(messagesOffset + index)"
              :key="item.id"
              quaternary
              block
              role="option"
              class="shell-spotlight-row"
              :class="{
                'shell-spotlight-row--active': activeIndex === messagesOffset + index,
              }"
              :data-spotlight-active="activeIndex === messagesOffset + index ? 'true' : undefined"
              :aria-selected="activeIndex === messagesOffset + index"
              :disabled="openingUserId !== null"
              :focusable="false"
              @mouseenter="activeIndex = messagesOffset + index"
              @click="activateRow({ kind: 'file', item })"
            >
              <NFlex align="center" :size="10" :wrap="false" class="shell-spotlight-row-inner">
                <NIcon class="shell-spotlight-message-icon" :size="15" :component="FileIcon" />
                <NFlex vertical :size="0" class="shell-spotlight-copy" align="start">
                  <NText class="shell-spotlight-title">{{ item.originalName }}</NText>
                  <NText depth="3" class="shell-spotlight-meta">{{ fileSecondLine(item) }}</NText>
                </NFlex>
                <NTag v-if="activeIndex === messagesOffset + index" size="small" :bordered="false">
                  ↵
                </NTag>
              </NFlex>
            </NButton>
            <NButton
              v-if="filesNextCursor"
              size="tiny"
              quaternary
              :loading="loadingMoreFiles"
              @click="loadMoreFiles"
            >
              {{ t("nav.searchLoadMore") }}
            </NButton>
          </NFlex>
        </div>
      </NScrollbar>
    </div>

    <template #footer>
      <NFlex class="shell-spotlight-footer" align="center" :size="16" :wrap="true">
        <NFlex align="center" :size="6">
          <NTag size="small" :bordered="false">↑</NTag>
          <NTag size="small" :bordered="false">↓</NTag>
          <NText depth="3">{{ t("nav.searchNavHint") }}</NText>
        </NFlex>
        <NFlex align="center" :size="6">
          <NTag size="small" :bordered="false">↵</NTag>
          <NText depth="3">{{ t("nav.searchOpenHint") }}</NText>
        </NFlex>
        <NFlex class="shell-spotlight-footer-end" align="center" :size="6">
          <NTag size="small" :bordered="false">{{ modKey }}K</NTag>
          <NText depth="3">{{ t("nav.searchToggleHint") }}</NText>
        </NFlex>
      </NFlex>
    </template>
  </NModal>
</template>

<style scoped>
.shell-spotlight {
  /* Solid modal surface — avoid translucent mixes with the page behind. */
  --n-color-modal: var(--n-color);
  background-color: var(--n-color) !important;
}

.shell-spotlight :deep(.n-card__content),
.shell-spotlight :deep(.n-card-header),
.shell-spotlight :deep(.n-card__footer) {
  background-color: var(--n-color);
}

.shell-spotlight :deep(.n-card-header) {
  padding: 12px 14px 10px;
  border-bottom: 1px solid var(--n-border-color);
}

.shell-spotlight :deep(.n-card__footer) {
  border-top: 1px solid var(--n-border-color);
}

.shell-spotlight-body {
  min-height: 148px;
}

.shell-spotlight-state {
  min-height: 148px;
  padding: 28px 20px;
  text-align: center;
}

.shell-spotlight-pending {
  padding: 14px 16px 18px;
}

.shell-spotlight-scroll {
  max-height: min(58vh, 440px);
}

.shell-spotlight-results {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 8px 10px 12px;
}

.shell-spotlight-heading {
  padding: 4px 6px 2px;
}

.shell-spotlight-row {
  height: auto;
  min-height: 44px;
  padding: 8px 10px;
  justify-content: flex-start;
  text-align: left;
}

.shell-spotlight-row-inner {
  width: 100%;
}

.shell-spotlight-copy {
  flex: 1;
  min-width: 0;
}

.shell-spotlight-skeleton-copy {
  flex: 1;
}

.shell-spotlight-skeleton-wide {
  width: 70%;
}

.shell-spotlight-skeleton-narrow {
  width: 40%;
}

.shell-spotlight-row--active {
  background: color-mix(in srgb, var(--primary-color) 12%, transparent) !important;
}

.shell-spotlight-title {
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: 600;
  line-height: 1.3;
  white-space: nowrap;
}

.shell-spotlight-meta {
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 12px;
  line-height: 1.3;
  white-space: nowrap;
}

.shell-spotlight-message-icon {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 28px;
  height: 28px;
  background: var(--n-action-color);
  border-radius: 8px;
}

.shell-spotlight-archive-icon {
  flex-shrink: 0;
  color: var(--n-text-color-3);
}

.shell-spotlight-footer {
  width: 100%;
}

.shell-spotlight-footer-end {
  margin-left: auto;
}

@media (max-width: 520px) {
  .shell-spotlight-footer-end {
    display: none;
  }
}
</style>
