<script setup lang="ts">
import { ChevronDownIcon, ChevronRightIcon, HashIcon, MessagesSquareIcon } from "@lucide/vue";
import { NBadge, NButton, NFlex, NText } from "naive-ui";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import DirectoryCreate from "@/components/layout/DirectoryCreate.vue";
import { useDirectoryQuery } from "@/composables/useDirectoryQuery";
import { useErrorMessage } from "@/composables/useErrorMessage";

const emit = defineEmits<{ navigate: [] }>();

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const { messageFor } = useErrorMessage();
const directoryQuery = useDirectoryQuery();

const expanded = ref(new Set<string>());
const seeded = ref(false);

const directory = computed(() => directoryQuery.data.value);

const privateRooms = computed(() =>
  (directory.value?.privateRooms ?? []).filter((room) => room.hiddenAt === null),
);
const groupRooms = computed(() =>
  (directory.value?.groupRooms ?? []).filter((room) => room.hiddenAt === null),
);

const isEmpty = computed(
  () =>
    directoryQuery.isSuccess.value &&
    (directory.value?.projects.length ?? 0) === 0 &&
    privateRooms.value.length === 0 &&
    groupRooms.value.length === 0,
);

const activeRoomId = computed(() => {
  if (route.name !== "rooms") {
    return null;
  }
  return String(route.params.roomId);
});

watch(
  directory,
  (value) => {
    if (!value || seeded.value) {
      return;
    }
    const next = new Set<string>();
    for (const project of value.projects) {
      next.add(projectKey(project.id));
      for (const workspace of project.workspaces) {
        next.add(workspaceKey(workspace.id));
      }
    }
    expanded.value = next;
    seeded.value = true;
  },
  { immediate: true },
);

function projectKey(id: string): string {
  return `project:${id}`;
}

function workspaceKey(id: string): string {
  return `workspace:${id}`;
}

function isOpen(key: string): boolean {
  return expanded.value.has(key);
}

function toggle(key: string): void {
  const next = new Set(expanded.value);
  if (next.has(key)) {
    next.delete(key);
  } else {
    next.add(key);
  }
  expanded.value = next;
}

function personLabel(person: { name: string | null; email: string }): string {
  const name = person.name?.trim() ?? "";
  if (name.length > 0) {
    return name;
  }
  return person.email;
}

function openRoom(roomId: string): void {
  void router.push({ name: "rooms", params: { roomId } });
  emit("navigate");
}

function isActive(roomId: string): boolean {
  return activeRoomId.value === roomId;
}

function roomKindLabel(kind: "ANNOUNCEMENT" | "CHAT"): string {
  return kind === "CHAT" ? t("rooms.chat") : t("rooms.thread");
}
</script>

<template>
  <NFlex class="directory-tree" vertical :size="4">
    <NText v-if="directoryQuery.isPending.value" depth="3">{{ t("common.loading") }}</NText>
    <NText v-else-if="directoryQuery.isError.value" type="error">
      {{ messageFor(directoryQuery.error.value) }}
    </NText>
    <NText v-else-if="isEmpty" depth="3">{{ t("directory.empty") }}</NText>

    <template v-else-if="directory">
      <template v-for="project in directory.projects" :key="project.id">
        <NFlex align="center" :size="0" :wrap="false">
          <NButton
            class="directory-branch-button"
            quaternary
            @click="toggle(projectKey(project.id))"
          >
            <NFlex align="center" :size="6" :wrap="false">
              <ChevronDownIcon v-if="isOpen(projectKey(project.id))" :size="16" />
              <ChevronRightIcon v-else :size="16" />
              <span>{{ project.name }}</span>
            </NFlex>
          </NButton>
          <DirectoryCreate
            v-if="project.membershipRole === 'ADMIN'"
            mode="workspace"
            :project-slug="project.slug"
          />
        </NFlex>
        <NFlex v-if="isOpen(projectKey(project.id))" class="directory-branch" vertical :size="2">
          <template v-for="workspace in project.workspaces" :key="workspace.id">
            <NFlex align="center" :size="0" :wrap="false">
              <NButton
                class="directory-branch-button"
                quaternary
                @click="toggle(workspaceKey(workspace.id))"
              >
                <NFlex align="center" :size="6" :wrap="false">
                  <ChevronDownIcon v-if="isOpen(workspaceKey(workspace.id))" :size="16" />
                  <ChevronRightIcon v-else :size="16" />
                  <span>{{ workspace.name }}</span>
                </NFlex>
              </NButton>
              <DirectoryCreate
                v-if="project.membershipRole === 'ADMIN'"
                mode="room"
                :project-slug="project.slug"
                :workspace-slug="workspace.slug"
              />
            </NFlex>
            <NFlex
              v-if="isOpen(workspaceKey(workspace.id))"
              class="directory-branch"
              vertical
              :size="2"
            >
              <NButton
                v-for="room in workspace.rooms"
                :key="room.id"
                quaternary
                block
                class="directory-room-button"
                :type="isActive(room.id) ? 'primary' : 'default'"
                @click="openRoom(room.id)"
              >
                <NFlex
                  justify="space-between"
                  align="center"
                  :wrap="false"
                  class="directory-room-row"
                >
                  <NFlex align="center" :size="6" :wrap="false">
                    <HashIcon v-if="room.kind === 'CHAT'" :size="16" aria-hidden="true" />
                    <MessagesSquareIcon
                      v-else-if="room.kind === 'ANNOUNCEMENT'"
                      :size="16"
                      aria-hidden="true"
                    />
                    <span class="directory-kind-label">{{ roomKindLabel(room.kind) }}</span>
                    <span>{{ room.name }}</span>
                  </NFlex>
                  <NBadge :value="room.unreadCount" :max="99" :show="room.unreadCount > 0" />
                </NFlex>
              </NButton>
            </NFlex>
          </template>
        </NFlex>
      </template>

      <template v-if="privateRooms.length > 0">
        <NText class="directory-section-label" depth="3">{{ t("directory.direct") }}</NText>
        <NButton
          v-for="room in privateRooms"
          :key="room.id"
          quaternary
          block
          class="directory-room-button"
          :type="isActive(room.id) ? 'primary' : 'default'"
          @click="openRoom(room.id)"
        >
          <NFlex justify="space-between" align="center" :wrap="false" class="directory-room-row">
            <span>{{ personLabel(room.otherUser) }}</span>
            <NBadge :value="room.unreadCount" :max="99" :show="room.unreadCount > 0" />
          </NFlex>
        </NButton>
      </template>

      <template v-if="groupRooms.length > 0">
        <NText class="directory-section-label" depth="3">{{ t("directory.groups") }}</NText>
        <NButton
          v-for="room in groupRooms"
          :key="room.id"
          quaternary
          block
          class="directory-room-button"
          :type="isActive(room.id) ? 'primary' : 'default'"
          @click="openRoom(room.id)"
        >
          <NFlex justify="space-between" align="center" :wrap="false" class="directory-room-row">
            <span>{{ room.name }}</span>
            <NBadge :value="room.unreadCount" :max="99" :show="room.unreadCount > 0" />
          </NFlex>
        </NButton>
      </template>
    </template>
  </NFlex>
</template>

<style scoped>
.directory-tree {
  padding: 0 8px 8px;
}

.directory-branch {
  padding-left: 12px;
}

.directory-branch-button {
  flex: 1;
  justify-content: flex-start;
}

.directory-room-button {
  justify-content: flex-start;
}

.directory-room-row {
  width: 100%;
}

.directory-kind-label {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.directory-section-label {
  padding: 8px 12px 0;
}
</style>
