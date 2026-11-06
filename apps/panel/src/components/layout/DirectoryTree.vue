<script setup lang="ts">
import {
  type DirectoryProject,
  type DirectoryWorkspace,
  type WorkspaceRoom,
  type WorkspaceRoomKind,
} from "@app/contracts";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  GripVerticalIcon,
  HashIcon,
  MessagesSquareIcon,
  PencilIcon,
} from "@lucide/vue";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { NBadge, NButton, NFlex, NText, useMessage } from "naive-ui";
import Sortable, { type SortableEvent } from "sortablejs";
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import { queryKeys } from "@/api/query-keys";
import { workspacesApi } from "@/api/workspaces.api";
import DirectoryCreate from "@/components/layout/DirectoryCreate.vue";
import DirectoryRenameDialog from "@/components/layout/DirectoryRenameDialog.vue";
import DirectPrivateSearch from "@/components/layout/DirectPrivateSearch.vue";
import PersonHotspot from "@/components/person/PersonHotspot.vue";
import PresenceIndicator from "@/components/presence/PresenceIndicator.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useDirectoryQuery } from "@/composables/useDirectoryQuery";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { isRoomRouteName } from "@/router";

const props = defineProps<{
  showArchived: boolean;
}>();

const emit = defineEmits<{ navigate: [] }>();

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const message = useMessage();
const queryClient = useQueryClient();
const { messageFor } = useErrorMessage();
const directoryQuery = useDirectoryQuery();

const expanded = ref(new Set<string>());
const seeded = ref(false);
const editingProjectId = ref<string | null>(null);
const reorderBusy = ref(false);

const rename = ref<{
  mode: "workspace" | "room";
  projectSlug: string;
  workspaceSlug: string;
  roomSlug?: string;
  initialName: string;
} | null>(null);

const workspaceListEls = new Map<string, HTMLElement>();
const roomListEls = new Map<string, HTMLElement>();
const sortables: Sortable[] = [];

const directory = computed(() => directoryQuery.data.value);

const privateRooms = computed(() =>
  (directory.value?.privateRooms ?? []).filter((room) => room.hiddenAt === null),
);
const groupRooms = computed(() =>
  (directory.value?.groupRooms ?? []).filter((room) => room.hiddenAt === null),
);

const showProjectsEmptyHint = computed(
  () =>
    directoryQuery.isSuccess.value &&
    (directory.value?.projects.length ?? 0) === 0 &&
    privateRooms.value.length === 0 &&
    groupRooms.value.length === 0,
);

const activeRoomId = computed(() => {
  if (!isRoomRouteName(route.name)) {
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

watch(
  [editingProjectId, directory, () => props.showArchived],
  async () => {
    destroySortables();
    await nextTick();
    setupSortables();
  },
  { flush: "post" },
);

onBeforeUnmount(() => {
  destroySortables();
});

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

function isEditing(projectId: string): boolean {
  return editingProjectId.value === projectId;
}

function toggleEdit(project: DirectoryProject): void {
  editingProjectId.value = editingProjectId.value === project.id ? null : project.id;
}

function activeRooms(workspace: DirectoryWorkspace): WorkspaceRoom[] {
  return workspace.rooms.filter((room) => room.archivedAt === null);
}

function archivedRooms(workspace: DirectoryWorkspace): WorkspaceRoom[] {
  if (!props.showArchived) {
    return [];
  }
  return workspace.rooms.filter((room) => room.archivedAt !== null);
}

function setWorkspaceListEl(projectId: string, el: Element | null): void {
  if (el instanceof HTMLElement) {
    workspaceListEls.set(projectId, el);
  } else {
    workspaceListEls.delete(projectId);
  }
}

function setRoomListEl(workspaceId: string, el: Element | null): void {
  if (el instanceof HTMLElement) {
    roomListEls.set(workspaceId, el);
  } else {
    roomListEls.delete(workspaceId);
  }
}

function destroySortables(): void {
  for (const sortable of sortables) {
    sortable.destroy();
  }
  sortables.length = 0;
}

function setupSortables(): void {
  const projectId = editingProjectId.value;
  if (!projectId || !directory.value) {
    return;
  }
  const project = directory.value.projects.find((row) => row.id === projectId);
  if (project?.membershipRole !== "ADMIN") {
    return;
  }

  const workspaceEl = workspaceListEls.get(projectId);
  if (workspaceEl) {
    sortables.push(
      Sortable.create(workspaceEl, {
        animation: 150,
        delay: 120,
        delayOnTouchOnly: true,
        handle: ".directory-drag-handle",
        filter: "button, a, input, textarea, select",
        preventOnFilter: false,
        onEnd: (event) => {
          void onWorkspaceReorder(project, event);
        },
      }),
    );
  }

  for (const workspace of project.workspaces) {
    if (!isOpen(workspaceKey(workspace.id))) {
      continue;
    }
    const roomEl = roomListEls.get(workspace.id);
    if (!roomEl) {
      continue;
    }
    sortables.push(
      Sortable.create(roomEl, {
        animation: 150,
        delay: 120,
        delayOnTouchOnly: true,
        handle: ".directory-drag-handle",
        filter: "button, a, input, textarea, select",
        preventOnFilter: false,
        onEnd: (event) => {
          void onRoomReorder(project, workspace, event);
        },
      }),
    );
  }
}

async function onWorkspaceReorder(project: DirectoryProject, event: SortableEvent): Promise<void> {
  if (event.oldIndex == null || event.newIndex == null || event.oldIndex === event.newIndex) {
    return;
  }
  const ids = project.workspaces.map((workspace) => workspace.id);
  const [moved] = ids.splice(event.oldIndex, 1);
  if (!moved) {
    return;
  }
  ids.splice(event.newIndex, 0, moved);
  reorderBusy.value = true;
  try {
    await workspacesApi.reorder(project.slug, { workspaceIds: ids });
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
    message.success(t("directory.orderSaved"));
  } catch (error) {
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
    message.error(messageFor(error));
  } finally {
    reorderBusy.value = false;
  }
}

async function onRoomReorder(
  project: DirectoryProject,
  workspace: DirectoryWorkspace,
  event: SortableEvent,
): Promise<void> {
  if (event.oldIndex == null || event.newIndex == null || event.oldIndex === event.newIndex) {
    return;
  }
  const ids = activeRooms(workspace).map((room) => room.id);
  const [moved] = ids.splice(event.oldIndex, 1);
  if (!moved) {
    return;
  }
  ids.splice(event.newIndex, 0, moved);
  reorderBusy.value = true;
  try {
    await workspacesApi.reorderRooms(project.slug, workspace.slug, { roomIds: ids });
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
    message.success(t("directory.orderSaved"));
  } catch (error) {
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
    message.error(messageFor(error));
  } finally {
    reorderBusy.value = false;
  }
}

function openRenameWorkspace(project: DirectoryProject, workspace: DirectoryWorkspace): void {
  rename.value = {
    mode: "workspace",
    projectSlug: project.slug,
    workspaceSlug: workspace.slug,
    initialName: workspace.name,
  };
}

function openRenameRoom(
  project: DirectoryProject,
  workspace: DirectoryWorkspace,
  room: WorkspaceRoom,
): void {
  rename.value = {
    mode: "room",
    projectSlug: project.slug,
    workspaceSlug: workspace.slug,
    roomSlug: room.slug,
    initialName: room.name,
  };
}

const archiveMutation = useMutation({
  mutationFn: (input: {
    projectSlug: string;
    workspaceSlug: string;
    roomSlug: string;
    restore: boolean;
  }) =>
    input.restore
      ? workspacesApi.restoreRoom(input.projectSlug, input.workspaceSlug, input.roomSlug)
      : workspacesApi.archiveRoom(input.projectSlug, input.workspaceSlug, input.roomSlug),
  onSuccess: async (_data, variables) => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
    message.success(variables.restore ? t("directory.roomRestored") : t("directory.roomArchived"));
  },
  onError: (error: unknown) => {
    message.error(messageFor(error));
  },
});

function onRoomClick(projectId: string, roomId: string): void {
  if (isEditing(projectId)) {
    return;
  }
  openRoom(roomId);
}

function roomKindLabel(kind: WorkspaceRoomKind): string {
  return kind === "CHAT" ? t("rooms.chat") : t("rooms.thread");
}
</script>

<template>
  <NFlex class="directory-tree" vertical :size="4">
    <NText v-if="directoryQuery.isPending.value" depth="3">{{ t("common.loading") }}</NText>
    <NText v-else-if="directoryQuery.isError.value" type="error">
      {{ messageFor(directoryQuery.error.value) }}
    </NText>

    <template v-else-if="directory">
      <NText v-if="showProjectsEmptyHint" depth="3">{{ t("directory.empty") }}</NText>
      <template v-for="project in directory.projects" :key="project.id">
        <NFlex class="directory-row" align="center" :wrap="false">
          <NButton
            class="directory-branch-button"
            quaternary
            size="small"
            @click="toggle(projectKey(project.id))"
          >
            <NFlex align="center" :size="6" :wrap="false">
              <ChevronDownIcon v-if="isOpen(projectKey(project.id))" :size="16" />
              <ChevronRightIcon v-else :size="16" />
              <span class="directory-label">{{ project.name }}</span>
            </NFlex>
          </NButton>
          <NFlex class="directory-row-actions" align="center" :size="0" :wrap="false">
            <NButton
              v-if="project.membershipRole === 'ADMIN'"
              quaternary
              size="small"
              :type="isEditing(project.id) ? 'primary' : 'default'"
              :title="isEditing(project.id) ? t('directory.doneEditing') : t('directory.edit')"
              :disabled="reorderBusy"
              @click="toggleEdit(project)"
            >
              <PencilIcon :size="16" />
            </NButton>
            <DirectoryCreate
              v-if="project.membershipRole === 'ADMIN'"
              mode="workspace"
              :project-slug="project.slug"
            />
          </NFlex>
        </NFlex>
        <div
          v-if="isOpen(projectKey(project.id))"
          :ref="(el) => setWorkspaceListEl(project.id, el as Element | null)"
          class="directory-branch"
        >
          <div
            v-for="workspace in project.workspaces"
            :key="workspace.id"
            class="directory-workspace-item"
            :data-id="workspace.id"
          >
            <NFlex class="directory-row" align="center" :wrap="false">
              <span
                v-if="isEditing(project.id)"
                class="directory-drag-handle"
                :title="t('directory.reorder')"
              >
                <GripVerticalIcon :size="14" aria-hidden="true" />
              </span>
              <NButton
                class="directory-branch-button"
                quaternary
                size="small"
                @click="toggle(workspaceKey(workspace.id))"
              >
                <NFlex align="center" :size="6" :wrap="false">
                  <ChevronDownIcon v-if="isOpen(workspaceKey(workspace.id))" :size="16" />
                  <ChevronRightIcon v-else :size="16" />
                  <span class="directory-label">{{ workspace.name }}</span>
                </NFlex>
              </NButton>
              <NFlex class="directory-row-actions" align="center" :size="0" :wrap="false">
                <NButton
                  v-if="isEditing(project.id)"
                  quaternary
                  :title="t('directory.rename')"
                  size="small"
                  @click="openRenameWorkspace(project, workspace)"
                >
                  <PencilIcon :size="16" />
                </NButton>
                <DirectoryCreate
                  v-if="project.membershipRole === 'ADMIN'"
                  mode="room"
                  :project-slug="project.slug"
                  :workspace-slug="workspace.slug"
                />
              </NFlex>
            </NFlex>
            <div v-if="isOpen(workspaceKey(workspace.id))" class="directory-branch">
              <div
                :ref="(el) => setRoomListEl(workspace.id, el as Element | null)"
                class="directory-room-list"
              >
                <div
                  v-for="room in activeRooms(workspace)"
                  :key="room.id"
                  class="directory-room-item"
                  :data-id="room.id"
                >
                  <NFlex class="directory-row" align="center" :size="0" :wrap="false">
                    <span
                      v-if="isEditing(project.id)"
                      class="directory-drag-handle"
                      :title="t('directory.reorder')"
                    >
                      <GripVerticalIcon :size="14" aria-hidden="true" />
                    </span>
                    <NButton
                      quaternary
                      class="directory-room-button"
                      size="small"
                      :type="isActive(room.id) ? 'primary' : 'default'"
                      @click="onRoomClick(project.id, room.id)"
                    >
                      <NFlex
                        justify="space-between"
                        align="center"
                        :wrap="false"
                        class="directory-room-row"
                      >
                        <NFlex align="center" :size="6" :wrap="false" class="directory-room-main">
                          <HashIcon v-if="room.kind === 'CHAT'" :size="16" />
                          <MessagesSquareIcon v-else-if="room.kind === 'ANNOUNCEMENT'" :size="16" />
                          <span class="directory-kind-label">{{ roomKindLabel(room.kind) }}</span>
                          <span class="directory-label">{{ room.name }}</span>
                        </NFlex>
                        <NBadge :value="room.unreadCount" :max="99" :show="room.unreadCount > 0" />
                      </NFlex>
                    </NButton>
                    <NFlex
                      v-if="isEditing(project.id)"
                      class="directory-row-actions"
                      align="center"
                      :size="0"
                      :wrap="false"
                    >
                      <NButton
                        size="small"
                        quaternary
                        :title="t('directory.rename')"
                        @click="openRenameRoom(project, workspace, room)"
                      >
                        <PencilIcon :size="16" />
                      </NButton>
                      <NButton
                        quaternary
                        size="small"
                        :title="t('directory.archive')"
                        :loading="archiveMutation.isPending.value"
                        @click="
                          archiveMutation.mutate({
                            projectSlug: project.slug,
                            workspaceSlug: workspace.slug,
                            roomSlug: room.slug,
                            restore: false,
                          })
                        "
                      >
                        <ArchiveIcon :size="14" />
                      </NButton>
                    </NFlex>
                  </NFlex>
                </div>
              </div>
              <div
                v-for="room in archivedRooms(workspace)"
                :key="room.id"
                class="directory-room-item"
              >
                <NFlex class="directory-row" align="center" :size="0" :wrap="false">
                  <NButton
                    quaternary
                    class="directory-room-button directory-room-button--archived"
                    size="small"
                    :type="isActive(room.id) ? 'primary' : 'default'"
                    @click="openRoom(room.id)"
                  >
                    <NFlex
                      justify="space-between"
                      align="center"
                      :wrap="false"
                      class="directory-room-row"
                    >
                      <NFlex align="center" :size="6" :wrap="false" class="directory-room-main">
                        <HashIcon v-if="room.kind === 'CHAT'" :size="16" aria-hidden="true" />
                        <MessagesSquareIcon
                          v-else-if="room.kind === 'ANNOUNCEMENT'"
                          :size="16"
                          aria-hidden="true"
                        />
                        <span class="directory-kind-label">{{ roomKindLabel(room.kind) }}</span>
                        <span class="directory-label">{{ room.name }}</span>
                      </NFlex>
                      <NBadge :value="room.unreadCount" :max="99" :show="room.unreadCount > 0" />
                    </NFlex>
                  </NButton>
                  <NFlex
                    v-if="isEditing(project.id)"
                    class="directory-row-actions"
                    align="center"
                    :size="0"
                    :wrap="false"
                  >
                    <NButton
                      quaternary
                      size="small"
                      :title="t('directory.restore')"
                      :loading="archiveMutation.isPending.value"
                      @click="
                        archiveMutation.mutate({
                          projectSlug: project.slug,
                          workspaceSlug: workspace.slug,
                          roomSlug: room.slug,
                          restore: true,
                        })
                      "
                    >
                      <ArchiveRestoreIcon :size="14" />
                    </NButton>
                  </NFlex>
                </NFlex>
              </div>
            </div>
          </div>
        </div>
      </template>

      <section class="directory-private">
        <NFlex
          class="directory-private-header"
          align="center"
          justify="space-between"
          :wrap="false"
        >
          <NText class="directory-section-label" depth="3">{{ t("directory.direct") }}</NText>
          <DirectPrivateSearch @navigate="emit('navigate')" />
        </NFlex>
        <div class="directory-private-list">
          <div
            v-for="room in privateRooms"
            :key="room.id"
            class="directory-private-entry"
            :class="{ 'directory-private-entry--active': isActive(room.id) }"
          >
            <PersonHotspot :person="room.otherUser" class="directory-private-face">
              <PresenceIndicator :user-id="room.otherUser.id">
                <PersonAvatar :person="room.otherUser" :size="22" />
              </PresenceIndicator>
            </PersonHotspot>
            <NButton
              quaternary
              block
              size="small"
              class="directory-private-button"
              :type="isActive(room.id) ? 'primary' : 'default'"
              @click="openRoom(room.id)"
            >
              <NFlex
                justify="space-between"
                align="center"
                :wrap="false"
                class="directory-private-row"
              >
                <span class="directory-label">{{ personLabel(room.otherUser) }}</span>
                <NBadge :value="room.unreadCount" :max="99" :show="room.unreadCount > 0" />
              </NFlex>
            </NButton>
          </div>
        </div>
      </section>

      <section v-if="groupRooms.length > 0" class="directory-groups">
        <NText class="directory-section-label" depth="3">{{ t("directory.groups") }}</NText>
        <div class="directory-groups-list">
          <NButton
            v-for="room in groupRooms"
            :key="room.id"
            quaternary
            block
            size="small"
            class="directory-groups-button"
            :type="isActive(room.id) ? 'primary' : 'default'"
            @click="openRoom(room.id)"
          >
            <NFlex
              justify="space-between"
              align="center"
              :wrap="false"
              class="directory-groups-row"
            >
              <span class="directory-label">{{ room.name }}</span>
              <NBadge :value="room.unreadCount" :max="99" :show="room.unreadCount > 0" />
            </NFlex>
          </NButton>
        </div>
      </section>
    </template>

    <DirectoryRenameDialog
      v-if="rename"
      :show="rename !== null"
      :mode="rename.mode"
      :project-slug="rename.projectSlug"
      :workspace-slug="rename.workspaceSlug"
      :room-slug="rename.roomSlug"
      :initial-name="rename.initialName"
      @update:show="(value) => !value && (rename = null)"
    />
  </NFlex>
</template>

<style scoped>
.directory-tree {
  padding: 0 8px 8px;
  min-width: 0;
}

.directory-tree :deep(svg) {
  flex-shrink: 0;
}

.directory-branch {
  padding-left: 12px;
  min-width: 0;
}

.directory-workspace-item,
.directory-room-item,
.directory-room-list {
  min-width: 0;
}

.directory-row {
  width: 100%;
  min-width: 0;
}

/* Only row children: vertical private/group buttons must not inherit flex collapse. */
.directory-row > .directory-branch-button,
.directory-row > .directory-room-button {
  flex: 1 1 0;
  min-width: 0;
  justify-content: flex-start;
  overflow: hidden;
}

.directory-private,
.directory-groups {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.directory-private-header {
  width: 100%;
  min-width: 0;
}

.directory-private-list,
.directory-groups-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.directory-private-entry {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  border-radius: 3px;
}

.directory-private-entry--active {
  background-color: color-mix(in srgb, var(--primary-color) 10%, transparent);
}

.directory-private-face {
  flex: 0 0 auto;
  margin-inline-start: 4px;
}

.directory-private-button,
.directory-groups-button {
  width: 100%;
  min-width: 0;
  justify-content: flex-start;
}

.directory-private-entry .directory-private-button {
  flex: 1 1 auto;
}

.directory-private-row,
.directory-groups-row {
  width: 100%;
  min-width: 0;
}

.directory-private-main {
  min-width: 0;
  flex: 1;
}

.directory-row-actions {
  flex: 0 0 auto;
}

.directory-drag-handle {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 18px;
  color: var(--n-text-color-3);
  cursor: grab;
}

.directory-drag-handle:active {
  cursor: grabbing;
}

.directory-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.directory-room-main {
  min-width: 0;
}

.directory-room-button--archived {
  opacity: 0.65;
}

.directory-room-row {
  width: 100%;
  min-width: 0;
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
