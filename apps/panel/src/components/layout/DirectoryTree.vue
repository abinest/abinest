<script setup lang="ts">
import {
  type DirectoryDirectRoom,
  type DirectoryProject,
  type DirectoryWorkspace,
  type WorkspaceRoom,
} from "@abinest/contracts";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  CheckIcon,
  ChevronDownIcon,
  EllipsisIcon,
  FolderPlusIcon,
  GripVerticalIcon,
  PencilIcon,
  PhoneIcon,
  UserPlusIcon,
  UsersIcon,
} from "@lucide/vue";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { type DropdownOption, NDropdown, NIcon, NSkeleton, NText, useMessage } from "naive-ui";
import Sortable, { type SortableEvent } from "sortablejs";
import { type Component, computed, h, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import { queryKeys } from "@/api/query-keys";
import { roomsApi } from "@/api/rooms.api";
import { workspacesApi } from "@/api/workspaces.api";
import DirectoryAction from "@/components/layout/directory/DirectoryAction.vue";
import DirectoryRoomRow from "@/components/layout/directory/DirectoryRoomRow.vue";
import DirectoryUnreadCount from "@/components/layout/directory/DirectoryUnreadCount.vue";
import DirectoryCreate from "@/components/layout/DirectoryCreate.vue";
import DirectoryCreateDialog from "@/components/layout/DirectoryCreateDialog.vue";
import DirectoryRenameDialog from "@/components/layout/DirectoryRenameDialog.vue";
import DirectPrivateSearch from "@/components/layout/DirectPrivateSearch.vue";
import PersonHotspot from "@/components/person/PersonHotspot.vue";
import PresenceIndicator from "@/components/presence/PresenceIndicator.vue";
import ProjectInviteDialog from "@/components/projects/ProjectInviteDialog.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useDirectoryQuery } from "@/composables/useDirectoryQuery";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { isRoomRouteName } from "@/router";
import { useCallStore } from "@/stores/call.store";

const props = defineProps<{
  showArchived: boolean;
}>();

const emit = defineEmits<{ navigate: [] }>();

const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const message = useMessage();
const queryClient = useQueryClient();
const { messageFor } = useErrorMessage();
const calls = useCallStore();
const directoryQuery = useDirectoryQuery(() => props.showArchived);

const expanded = ref(new Set<string>());
const seeded = ref(false);
const editingProjectId = ref<string | null>(null);
const reorderBusy = ref(false);
const createWorkspaceSlug = ref<string | null>(null);
const inviteSlug = ref<string | null>(null);
const menuProjectId = ref<string | null>(null);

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

const directRooms = computed(() =>
  (directory.value?.directRooms ?? []).filter(
    (room) => room.hiddenAt === null || (props.showArchived && room.kind === "GROUP"),
  ),
);

const hideError = ref<string | null>(null);

const hideMutation = useMutation({
  mutationFn: (input: { roomId: string; hidden: boolean }) =>
    roomsApi.markHidden(input.roomId, { hidden: input.hidden }),
  onSuccess: async (room, input) => {
    queryClient.setQueryData(queryKeys.rooms.detail(room.id), room);
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
    message.success(t(input.hidden ? "directory.groupArchived" : "directory.groupRestored"));
  },
  onError: (error: unknown) => {
    hideError.value = messageFor(error);
  },
});

function isHiding(roomId: string): boolean {
  return hideMutation.isPending.value && hideMutation.variables.value?.roomId === roomId;
}

function toggleArchived(room: DirectoryDirectRoom): void {
  if (hideMutation.isPending.value) {
    return;
  }
  hideError.value = null;
  hideMutation.mutate({ roomId: room.id, hidden: room.hiddenAt === null });
}

function archiveLabel(room: DirectoryDirectRoom): string {
  const key = room.hiddenAt === null ? "directory.archiveGroup" : "directory.restoreGroup";
  return t(key, { name: directLabel(room) });
}

const showProjectsEmptyHint = computed(
  () =>
    directoryQuery.isSuccess.value &&
    (directory.value?.projects.length ?? 0) === 0 &&
    directRooms.value.length === 0,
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

function directLabel(room: DirectoryDirectRoom): string {
  if (room.kind === "GROUP") {
    return room.name;
  }
  const name = room.otherUser.name?.trim() ?? "";
  return name.length > 0 ? name : room.otherUser.email;
}

function hasLiveCall(room: DirectoryDirectRoom): boolean {
  return room.kind === "GROUP" && room.leftAt === null && calls.callInRoom(room.id) !== null;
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

function menuIcon(icon: Component) {
  return () => h(NIcon, null, { default: () => h(icon) });
}

function projectMenuOptions(project: DirectoryProject): DropdownOption[] {
  const editing = isEditing(project.id);
  return [
    { key: "invite", label: t("directory.invite"), icon: menuIcon(UserPlusIcon) },
    { key: "add-workspace", label: t("directory.addWorkspace"), icon: menuIcon(FolderPlusIcon) },
    {
      key: "edit",
      label: editing ? t("directory.doneEditing") : t("directory.edit"),
      icon: menuIcon(editing ? CheckIcon : PencilIcon),
      disabled: reorderBusy.value,
    },
    { key: "members", label: t("directory.manageMembers"), icon: menuIcon(UsersIcon) },
  ];
}

function onProjectAction(project: DirectoryProject, key: string): void {
  if (key === "invite") {
    inviteSlug.value = project.slug;
  } else if (key === "add-workspace") {
    createWorkspaceSlug.value = project.slug;
  } else if (key === "edit") {
    toggleEdit(project);
  } else if (key === "members") {
    void router.push({ name: "project-members", params: { slug: project.slug } });
    emit("navigate");
  }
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

function toggleRoomArchive(
  project: DirectoryProject,
  workspace: DirectoryWorkspace,
  room: WorkspaceRoom,
): void {
  archiveMutation.mutate({
    projectSlug: project.slug,
    workspaceSlug: workspace.slug,
    roomSlug: room.slug,
    restore: room.archivedAt !== null,
  });
}

function isArchiveBusy(
  project: DirectoryProject,
  workspace: DirectoryWorkspace,
  room: WorkspaceRoom,
): boolean {
  const input = archiveMutation.variables.value;
  return (
    archiveMutation.isPending.value &&
    input?.projectSlug === project.slug &&
    input.workspaceSlug === workspace.slug &&
    input.roomSlug === room.slug
  );
}

function roomCurrent(roomId: string): "page" | undefined {
  return isActive(roomId) ? "page" : undefined;
}

function projectInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? "")
    .join("")
    .toLocaleUpperCase(locale.value);
}

function workspaceUnread(workspace: DirectoryWorkspace): number {
  return activeRooms(workspace).reduce((total, room) => total + room.unreadCount, 0);
}

function projectUnread(project: DirectoryProject): number {
  return project.workspaces.reduce((total, workspace) => total + workspaceUnread(workspace), 0);
}
</script>

<template>
  <div class="directory-tree">
    <div v-if="directoryQuery.isPending.value" class="directory-pending">
      <span class="directory-sr-only">{{ t("common.loading") }}</span>
      <div class="directory-skeleton" aria-hidden="true">
        <NSkeleton text class="directory-skeleton-project" />
        <NSkeleton text class="directory-skeleton-workspace" />
        <NSkeleton text class="directory-skeleton-room" />
        <NSkeleton text class="directory-skeleton-room directory-skeleton-room--short" />
        <NSkeleton text class="directory-skeleton-workspace" />
        <NSkeleton text class="directory-skeleton-room" />
      </div>
    </div>
    <NText v-else-if="directoryQuery.isError.value" class="directory-note" type="error">
      {{ messageFor(directoryQuery.error.value) }}
    </NText>

    <template v-else-if="directory">
      <p v-if="showProjectsEmptyHint" class="directory-note directory-empty">
        {{ t("directory.empty") }}
      </p>
      <section
        v-for="project in directory.projects"
        :key="project.id"
        class="directory-project"
        :class="{ 'directory-project--editing': isEditing(project.id) }"
      >
        <div class="directory-project-header">
          <div class="directory-row directory-row--project">
            <button
              type="button"
              class="directory-row-main directory-branch-button"
              :aria-expanded="isOpen(projectKey(project.id))"
              @click="toggle(projectKey(project.id))"
            >
              <span class="directory-monogram" aria-hidden="true">
                {{ projectInitials(project.name) }}
              </span>
              <span class="directory-label" :title="project.name">{{ project.name }}</span>
              <ChevronDownIcon class="directory-chevron" :size="13" aria-hidden="true" />
              <DirectoryUnreadCount
                v-if="!isOpen(projectKey(project.id))"
                :count="projectUnread(project)"
              />
            </button>
            <span
              v-if="project.membershipRole === 'ADMIN'"
              class="directory-row-actions"
              :class="{ 'directory-row-actions--pinned': isEditing(project.id) }"
            >
              <DirectoryAction
                v-if="isEditing(project.id)"
                class="directory-done directory-project-done"
                :icon="CheckIcon"
                :label="t('directory.doneEditing')"
                :disabled="reorderBusy"
                @click="toggleEdit(project)"
              />
              <NDropdown
                trigger="click"
                placement="bottom-end"
                :options="projectMenuOptions(project)"
                @select="(key: string) => onProjectAction(project, key)"
                @update:show="(show: boolean) => (menuProjectId = show ? project.id : null)"
              >
                <DirectoryAction
                  class="directory-project-menu"
                  :class="{ 'directory-action--open': menuProjectId === project.id }"
                  :icon="EllipsisIcon"
                  :label="t('directory.projectActions')"
                />
              </NDropdown>
            </span>
          </div>
        </div>
        <div
          v-if="isOpen(projectKey(project.id))"
          :ref="(el) => setWorkspaceListEl(project.id, el as Element | null)"
          class="directory-workspaces"
        >
          <div
            v-for="workspace in project.workspaces"
            :key="workspace.id"
            class="directory-workspace-item"
            :data-id="workspace.id"
          >
            <div class="directory-row directory-row--workspace">
              <span
                v-if="isEditing(project.id)"
                class="directory-drag-handle"
                :title="t('directory.reorder')"
              >
                <GripVerticalIcon :size="14" aria-hidden="true" />
              </span>
              <button
                type="button"
                class="directory-row-main directory-branch-button"
                :aria-expanded="isOpen(workspaceKey(workspace.id))"
                @click="toggle(workspaceKey(workspace.id))"
              >
                <span class="directory-label" :title="workspace.name">{{ workspace.name }}</span>
                <ChevronDownIcon class="directory-chevron" :size="12" aria-hidden="true" />
                <DirectoryUnreadCount
                  v-if="!isOpen(workspaceKey(workspace.id))"
                  :count="workspaceUnread(workspace)"
                />
              </button>
              <span
                v-if="project.membershipRole === 'ADMIN'"
                class="directory-row-actions"
                :class="{ 'directory-row-actions--pinned': isEditing(project.id) }"
              >
                <DirectoryAction
                  v-if="isEditing(project.id)"
                  :icon="PencilIcon"
                  :label="t('directory.rename')"
                  @click="openRenameWorkspace(project, workspace)"
                />
                <DirectoryCreate :project-slug="project.slug" :workspace-slug="workspace.slug" />
              </span>
            </div>
            <template v-if="isOpen(workspaceKey(workspace.id))">
              <div
                :ref="(el) => setRoomListEl(workspace.id, el as Element | null)"
                class="directory-list"
              >
                <DirectoryRoomRow
                  v-for="room in activeRooms(workspace)"
                  :key="room.id"
                  :room="room"
                  :active="isActive(room.id)"
                  :editing="isEditing(project.id)"
                  :busy="isArchiveBusy(project, workspace, room)"
                  @open="onRoomClick(project.id, room.id)"
                  @rename="openRenameRoom(project, workspace, room)"
                  @toggle-archive="toggleRoomArchive(project, workspace, room)"
                />
              </div>
              <div v-if="archivedRooms(workspace).length > 0" class="directory-list">
                <DirectoryRoomRow
                  v-for="room in archivedRooms(workspace)"
                  :key="room.id"
                  :room="room"
                  :active="isActive(room.id)"
                  :editing="isEditing(project.id)"
                  :busy="isArchiveBusy(project, workspace, room)"
                  @open="openRoom(room.id)"
                  @toggle-archive="toggleRoomArchive(project, workspace, room)"
                />
              </div>
            </template>
          </div>
        </div>
      </section>

      <section class="directory-private">
        <div class="directory-section-header">
          <span class="directory-section-label">{{ t("directory.direct") }}</span>
          <DirectPrivateSearch @navigate="emit('navigate')" />
        </div>
        <div class="directory-list">
          <div
            v-for="room in directRooms"
            :key="room.id"
            class="directory-row directory-private-entry"
            :class="{
              'directory-row--active': isActive(room.id),
              'directory-row--unread': room.unreadCount > 0,
              'directory-row--archived': room.hiddenAt !== null,
              'directory-private-entry--archived': room.hiddenAt !== null,
            }"
          >
            <span v-if="room.kind === 'PRIVATE'" class="directory-face">
              <PersonHotspot :person="room.otherUser">
                <PresenceIndicator :user-id="room.otherUser.id" :size="7">
                  <PersonAvatar :person="room.otherUser" :size="20" />
                </PresenceIndicator>
              </PersonHotspot>
            </span>
            <span v-else class="directory-face directory-group-face" aria-hidden="true">
              <UsersIcon :size="12" />
            </span>
            <button
              type="button"
              class="directory-row-main directory-private-button"
              :aria-current="roomCurrent(room.id)"
              @click="openRoom(room.id)"
            >
              <span class="directory-label" :title="directLabel(room)">{{
                directLabel(room)
              }}</span>
              <span
                v-if="hasLiveCall(room)"
                class="directory-state-glyph directory-live-call"
                role="img"
                :aria-label="t('calls.inProgress')"
                :title="t('calls.inProgress')"
              >
                <PhoneIcon :size="13" aria-hidden="true" />
              </span>
              <DirectoryUnreadCount :count="room.unreadCount" />
            </button>
            <span v-if="room.leftAt !== null" class="directory-row-actions">
              <DirectoryAction
                class="directory-group-archive"
                :icon="room.hiddenAt === null ? ArchiveIcon : ArchiveRestoreIcon"
                :label="archiveLabel(room)"
                :loading="isHiding(room.id)"
                :disabled="hideMutation.isPending.value"
                @click="toggleArchived(room)"
              />
            </span>
          </div>
        </div>
        <NText v-if="hideError" class="directory-note directory-hide-error" type="error">{{
          hideError
        }}</NText>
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
    <DirectoryCreateDialog
      :show="createWorkspaceSlug !== null"
      :project-slug="createWorkspaceSlug ?? ''"
      @update:show="(value) => !value && (createWorkspaceSlug = null)"
    />
    <ProjectInviteDialog
      :show="inviteSlug !== null"
      :project-slug="inviteSlug ?? ''"
      @update:show="(value) => !value && (inviteSlug = null)"
    />
  </div>
</template>

<style scoped>
.directory-tree {
  min-width: 0;
  padding: 0 8px 16px;
  font-size: 13px;
  line-height: 1.3;
}

.directory-project {
  min-width: 0;
  padding-bottom: 10px;
}

.directory-project-header {
  position: sticky;
  top: 0;
  z-index: 1;
  padding-block: 8px 2px;
  background: var(--card-color);
}

.directory-row--project {
  color: var(--text-color-2);
  font-weight: 600;
}

.directory-monogram {
  display: inline-flex;
  box-sizing: border-box;
  flex: 0 0 20px;
  align-items: center;
  justify-content: center;
  height: 20px;
  border: 1px solid var(--divider-color);
  border-radius: 5px;
  background: var(--card-color);
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.directory-row--workspace {
  color: var(--text-color-3);
  font-size: 12px;
  font-weight: 500;
}

.directory-workspace-item {
  min-width: 0;
}

.directory-workspace-item + .directory-workspace-item {
  margin-top: 6px;
}

.directory-chevron {
  flex-shrink: 0;
  margin-inline-start: -3px;
  color: var(--text-color-3);
  transition:
    transform 150ms ease-out,
    opacity 120ms ease-out;
}

.directory-branch-button[aria-expanded="false"] > .directory-chevron {
  transform: rotate(-90deg);
}

@media (hover: hover) {
  .directory-branch-button[aria-expanded="true"] > .directory-chevron {
    opacity: 0;
  }

  .directory-row:hover > .directory-branch-button > .directory-chevron,
  .directory-branch-button:focus-visible > .directory-chevron {
    opacity: 1;
  }
}

.directory-done {
  color: var(--primary-color);
}

.directory-list {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.directory-list + .directory-list {
  margin-top: 1px;
}

.directory-private {
  padding-top: 8px;
  border-top: 1px solid var(--divider-color);
}

.directory-section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: var(--dir-row-height);
  padding-inline: 8px 3px;
}

.directory-section-label {
  color: var(--text-color-3);
  font-size: 12px;
  font-weight: 500;
}

.directory-face {
  display: inline-flex;
  flex: 0 0 20px;
  justify-content: center;
  margin-inline-start: 8px;
}

.directory-face :deep(.person-avatar) {
  font-size: 9px;
  font-weight: 600;
}

.directory-live-call {
  display: inline-flex;
}

.directory-group-face {
  align-items: center;
  height: 20px;
  border-radius: 999px;
  background: var(--pressed-color);
  color: var(--text-color-3);
}

.directory-private-entry--archived > .directory-face {
  opacity: 0.65;
}

.directory-note {
  display: block;
  margin: 0;
  padding: 8px;
  font-size: 12px;
  line-height: 1.45;
}

.directory-empty {
  color: var(--text-color-3);
}

.directory-skeleton {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 14px 8px;
}

.directory-skeleton > * {
  height: 12px;
}

.directory-skeleton-project {
  width: 62%;
}

.directory-skeleton-workspace {
  width: 34%;
}

.directory-skeleton-room {
  width: 74%;
}

.directory-skeleton-room--short {
  width: 52%;
}

@media (prefers-reduced-motion: reduce) {
  .directory-chevron {
    transition: none;
  }
}
</style>
