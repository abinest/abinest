<script setup lang="ts">
import {
  type DirectoryDirectRoom,
  type DirectoryProject,
  type DirectoryWorkspace,
  type WorkspaceRoom,
  type WorkspaceRoomKind,
} from "@abinest/contracts";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  EllipsisIcon,
  FolderPlusIcon,
  GripVerticalIcon,
  HashIcon,
  MessagesSquareIcon,
  PencilIcon,
  UserPlusIcon,
  UsersIcon,
} from "@lucide/vue";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import {
  type DropdownOption,
  NAvatar,
  NBadge,
  NButton,
  NDropdown,
  NEmpty,
  NFlex,
  NIcon,
  NSkeleton,
  NText,
  useMessage,
} from "naive-ui";
import Sortable, { type SortableEvent } from "sortablejs";
import { type Component, computed, h, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import { queryKeys } from "@/api/query-keys";
import { roomsApi } from "@/api/rooms.api";
import { workspacesApi } from "@/api/workspaces.api";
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
const directoryQuery = useDirectoryQuery(() => props.showArchived);

const expanded = ref(new Set<string>());
const seeded = ref(false);
const editingProjectId = ref<string | null>(null);
const reorderBusy = ref(false);
const createWorkspaceSlug = ref<string | null>(null);
const inviteSlug = ref<string | null>(null);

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

function roomKindLabel(kind: WorkspaceRoomKind): string {
  return kind === "CHAT" ? t("rooms.chat") : t("rooms.thread");
}

function roomCurrent(roomId: string): "page" | undefined {
  return isActive(roomId) ? "page" : undefined;
}
</script>

<template>
  <NFlex class="directory-tree" vertical :size="0">
    <div v-if="directoryQuery.isPending.value" class="directory-pending">
      <NText class="directory-pending-label" depth="3">{{ t("common.loading") }}</NText>
      <div class="directory-skeleton" aria-hidden="true">
        <NSkeleton text class="directory-skeleton-project" />
        <NSkeleton text class="directory-skeleton-workspace" />
        <NSkeleton text class="directory-skeleton-room" />
        <NSkeleton text class="directory-skeleton-room" />
        <NSkeleton text class="directory-skeleton-section" />
        <NSkeleton text class="directory-skeleton-direct" />
      </div>
    </div>
    <NText v-else-if="directoryQuery.isError.value" class="directory-error" type="error">
      {{ messageFor(directoryQuery.error.value) }}
    </NText>

    <template v-else-if="directory">
      <NEmpty
        v-if="showProjectsEmptyHint"
        class="directory-empty"
        size="small"
        :show-icon="false"
        :description="t('directory.empty')"
      />
      <section
        v-for="project in directory.projects"
        :key="project.id"
        class="directory-project"
        :class="{ 'directory-project--editing': isEditing(project.id) }"
      >
        <NFlex class="directory-row" align="center" :wrap="false">
          <NButton
            class="directory-branch-button"
            quaternary
            size="small"
            :aria-expanded="isOpen(projectKey(project.id))"
            @click="toggle(projectKey(project.id))"
          >
            <NFlex align="center" :size="8" :wrap="false">
              <span class="directory-chevron" aria-hidden="true">
                <ChevronDownIcon v-if="isOpen(projectKey(project.id))" :size="14" />
                <ChevronRightIcon v-else :size="14" />
              </span>
              <span class="directory-label directory-label--project" :title="project.name">{{
                project.name
              }}</span>
            </NFlex>
          </NButton>
          <NFlex
            v-if="project.membershipRole === 'ADMIN'"
            class="directory-row-actions"
            align="center"
            :size="0"
            :wrap="false"
          >
            <NButton
              v-if="isEditing(project.id)"
              class="directory-tool directory-tool--on directory-project-done"
              quaternary
              circle
              size="tiny"
              :aria-label="t('directory.doneEditing')"
              :title="t('directory.doneEditing')"
              :disabled="reorderBusy"
              @click="toggleEdit(project)"
            >
              <template #icon>
                <NIcon :size="14" :component="CheckIcon" />
              </template>
            </NButton>
            <NDropdown
              trigger="click"
              placement="bottom-end"
              :options="projectMenuOptions(project)"
              @select="(key: string) => onProjectAction(project, key)"
            >
              <NButton
                class="directory-tool directory-project-menu"
                quaternary
                circle
                size="tiny"
                :aria-label="t('directory.projectActions')"
                :title="t('directory.projectActions')"
              >
                <template #icon>
                  <NIcon :size="14" :component="EllipsisIcon" />
                </template>
              </NButton>
            </NDropdown>
          </NFlex>
        </NFlex>
        <div
          v-if="isOpen(projectKey(project.id))"
          :ref="(el) => setWorkspaceListEl(project.id, el as Element | null)"
          class="directory-branch directory-branch--workspaces"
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
                :aria-expanded="isOpen(workspaceKey(workspace.id))"
                @click="toggle(workspaceKey(workspace.id))"
              >
                <NFlex align="center" :size="8" :wrap="false">
                  <span class="directory-chevron" aria-hidden="true">
                    <ChevronDownIcon v-if="isOpen(workspaceKey(workspace.id))" :size="14" />
                    <ChevronRightIcon v-else :size="14" />
                  </span>
                  <span
                    class="directory-label directory-label--workspace"
                    :title="workspace.name"
                    >{{ workspace.name }}</span
                  >
                </NFlex>
              </NButton>
              <NFlex class="directory-row-actions" align="center" :size="0" :wrap="false">
                <NButton
                  v-if="isEditing(project.id)"
                  quaternary
                  circle
                  size="tiny"
                  :title="t('directory.rename')"
                  @click="openRenameWorkspace(project, workspace)"
                >
                  <template #icon>
                    <NIcon :size="14" :component="PencilIcon" />
                  </template>
                </NButton>
                <DirectoryCreate
                  v-if="project.membershipRole === 'ADMIN'"
                  :project-slug="project.slug"
                  :workspace-slug="workspace.slug"
                />
              </NFlex>
            </NFlex>
            <div
              v-if="isOpen(workspaceKey(workspace.id))"
              class="directory-branch directory-branch--rooms"
            >
              <div
                :ref="(el) => setRoomListEl(workspace.id, el as Element | null)"
                class="directory-room-list"
              >
                <div
                  v-for="room in activeRooms(workspace)"
                  :key="room.id"
                  class="directory-room-item"
                  :class="{ 'directory-leaf--active': isActive(room.id) }"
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
                      :aria-current="roomCurrent(room.id)"
                      @click="onRoomClick(project.id, room.id)"
                    >
                      <NFlex
                        justify="space-between"
                        align="center"
                        :wrap="false"
                        class="directory-room-row"
                      >
                        <NFlex align="center" :size="8" :wrap="false" class="directory-room-main">
                          <HashIcon
                            v-if="room.kind === 'CHAT'"
                            class="directory-kind-icon"
                            :size="16"
                            aria-hidden="true"
                          />
                          <MessagesSquareIcon
                            v-else-if="room.kind === 'ANNOUNCEMENT'"
                            class="directory-kind-icon"
                            :size="16"
                            aria-hidden="true"
                          />
                          <span class="directory-kind-label">{{ roomKindLabel(room.kind) }}</span>
                          <span
                            class="directory-label directory-label--room"
                            :class="{ 'directory-label--unread': room.unreadCount > 0 }"
                            :title="room.name"
                          >
                            {{ room.name }}
                          </span>
                        </NFlex>
                        <NBadge
                          type="success"
                          :value="room.unreadCount"
                          :max="99"
                          :show="room.unreadCount > 0"
                        />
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
                        circle
                        size="tiny"
                        :title="t('directory.rename')"
                        @click="openRenameRoom(project, workspace, room)"
                      >
                        <template #icon>
                          <NIcon :size="14" :component="PencilIcon" />
                        </template>
                      </NButton>
                      <NButton
                        quaternary
                        circle
                        size="tiny"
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
                        <template #icon>
                          <NIcon :size="14" :component="ArchiveIcon" />
                        </template>
                      </NButton>
                    </NFlex>
                  </NFlex>
                </div>
              </div>
              <div
                v-for="room in archivedRooms(workspace)"
                :key="room.id"
                class="directory-room-item directory-room-item--archived"
                :class="{ 'directory-leaf--active': isActive(room.id) }"
              >
                <NFlex class="directory-row" align="center" :size="0" :wrap="false">
                  <NButton
                    quaternary
                    class="directory-room-button"
                    size="small"
                    :aria-current="roomCurrent(room.id)"
                    @click="openRoom(room.id)"
                  >
                    <NFlex
                      justify="space-between"
                      align="center"
                      :wrap="false"
                      class="directory-room-row"
                    >
                      <NFlex align="center" :size="8" :wrap="false" class="directory-room-main">
                        <HashIcon
                          v-if="room.kind === 'CHAT'"
                          class="directory-kind-icon"
                          :size="16"
                          aria-hidden="true"
                        />
                        <MessagesSquareIcon
                          v-else-if="room.kind === 'ANNOUNCEMENT'"
                          class="directory-kind-icon"
                          :size="16"
                          aria-hidden="true"
                        />
                        <span class="directory-kind-label">{{ roomKindLabel(room.kind) }}</span>
                        <span
                          class="directory-label directory-label--room"
                          :class="{ 'directory-label--unread': room.unreadCount > 0 }"
                          :title="room.name"
                        >
                          {{ room.name }}
                        </span>
                      </NFlex>
                      <NBadge
                        type="success"
                        :value="room.unreadCount"
                        :max="99"
                        :show="room.unreadCount > 0"
                      />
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
                      circle
                      size="tiny"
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
                      <template #icon>
                        <NIcon :size="14" :component="ArchiveRestoreIcon" />
                      </template>
                    </NButton>
                  </NFlex>
                </NFlex>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="directory-section directory-private">
        <NFlex
          class="directory-section-header"
          align="center"
          justify="space-between"
          :wrap="false"
        >
          <NText class="directory-section-label" depth="3">{{ t("directory.direct") }}</NText>
          <div class="directory-section-action">
            <DirectPrivateSearch @navigate="emit('navigate')" />
          </div>
        </NFlex>
        <div class="directory-private-list">
          <div
            v-for="room in directRooms"
            :key="room.id"
            class="directory-private-entry"
            :class="{
              'directory-leaf--active': isActive(room.id),
              'directory-private-entry--archived': room.hiddenAt !== null,
            }"
          >
            <PersonHotspot
              v-if="room.kind === 'PRIVATE'"
              :person="room.otherUser"
              class="directory-private-face"
            >
              <PresenceIndicator :user-id="room.otherUser.id">
                <PersonAvatar :person="room.otherUser" :size="24" />
              </PresenceIndicator>
            </PersonHotspot>
            <NAvatar v-else class="directory-private-face" round :size="24" aria-hidden="true">
              <NIcon :size="14" :component="UsersIcon" />
            </NAvatar>
            <NButton
              quaternary
              block
              size="small"
              class="directory-private-button"
              :aria-current="roomCurrent(room.id)"
              @click="openRoom(room.id)"
            >
              <NFlex
                justify="space-between"
                align="center"
                :wrap="false"
                class="directory-private-row"
              >
                <span
                  class="directory-label directory-label--room"
                  :class="{ 'directory-label--unread': room.unreadCount > 0 }"
                  :title="directLabel(room)"
                >
                  {{ directLabel(room) }}
                </span>
                <NBadge
                  type="success"
                  :value="room.unreadCount"
                  :max="99"
                  :show="room.unreadCount > 0"
                />
              </NFlex>
            </NButton>
            <NButton
              v-if="room.leftAt !== null"
              quaternary
              circle
              size="tiny"
              class="directory-group-archive"
              :title="archiveLabel(room)"
              :aria-label="archiveLabel(room)"
              :loading="isHiding(room.id)"
              :disabled="hideMutation.isPending.value"
              @click="toggleArchived(room)"
            >
              <template #icon>
                <NIcon
                  :size="14"
                  :component="room.hiddenAt === null ? ArchiveIcon : ArchiveRestoreIcon"
                />
              </template>
            </NButton>
          </div>
        </div>
        <NText v-if="hideError" class="directory-hide-error" type="error">{{ hideError }}</NText>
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
  </NFlex>
</template>

<style scoped>
.directory-tree {
  min-width: 0;
  padding: 8px 10px 16px;
}

.directory-tree :deep(svg) {
  flex-shrink: 0;
}

.directory-pending,
.directory-error,
.directory-empty {
  padding: 12px 8px;
}

.directory-pending-label {
  display: block;
  margin-bottom: 12px;
}

.directory-skeleton {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.directory-skeleton-project,
.directory-skeleton-workspace,
.directory-skeleton-room,
.directory-skeleton-section,
.directory-skeleton-direct {
  height: 12px;
}

.directory-skeleton-project {
  width: 68%;
}

.directory-skeleton-workspace {
  width: 58%;
  margin-inline-start: 18px;
}

.directory-skeleton-room {
  width: 72%;
  margin-inline-start: 36px;
}

.directory-skeleton-section {
  width: 32%;
  margin-top: 8px;
}

.directory-skeleton-direct {
  width: 64%;
}

.directory-project {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  padding: 8px 0 14px;
}

.directory-project + .directory-project {
  margin-top: 8px;
  padding-top: 14px;
  border-top: 1px solid var(--n-border-color);
}

.directory-tool--on {
  background-color: color-mix(in srgb, var(--n-text-color) 10%, transparent);
}

.directory-branch--workspaces {
  padding-left: 14px;
  margin-top: 8px;
}

.directory-branch {
  min-width: 0;
}

.directory-section-header .directory-section-label {
  flex: 1;
  min-width: 0;
}

.directory-section-action {
  flex: 0 0 auto;
}

.directory-branch--rooms {
  padding-left: 18px;
  margin-top: 6px;
}

.directory-project--editing .directory-branch--workspaces {
  padding-left: 6px;
}

.directory-project--editing .directory-branch--rooms {
  padding-left: 8px;
}

.directory-project--editing .directory-kind-icon {
  display: none;
}

.directory-project--editing .directory-label--room,
.directory-project--editing .directory-label--workspace {
  white-space: normal;
  overflow: visible;
  text-overflow: unset;
  line-height: 1.25;
}

.directory-project--editing .directory-room-button,
.directory-project--editing .directory-branch-button {
  height: auto;
  min-height: 36px;
  padding-block: 6px;
}

.directory-workspace-item,
.directory-room-item,
.directory-room-list {
  min-width: 0;
}

.directory-workspace-item + .directory-workspace-item {
  margin-top: 8px;
}

.directory-room-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.directory-row {
  width: 100%;
  min-width: 0;
}

.directory-row > .directory-branch-button,
.directory-row > .directory-room-button {
  flex: 1 1 0;
  min-width: 0;
  justify-content: flex-start;
  overflow: hidden;
}

.directory-branch-button,
.directory-room-button,
.directory-private-button {
  height: 36px;
  padding: 0 8px;
  justify-content: flex-start;
  transition: background-color 180ms ease-out;
}

.directory-chevron {
  display: inline-flex;
  flex: 0 0 16px;
  align-items: center;
  justify-content: center;
  color: var(--n-text-color-3);
}

.directory-kind-icon {
  color: var(--n-text-color-3);
}

.directory-leaf--active {
  border-radius: 3px;
  background-color: color-mix(in srgb, var(--primary-color) 12%, transparent);
}

.directory-leaf--active .directory-label--room {
  font-weight: 600;
}

.directory-leaf--active .directory-kind-icon {
  color: var(--primary-color);
}

.directory-room-item--archived {
  opacity: 0.65;
}

.directory-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--n-border-color);
}

.directory-section-header {
  width: 100%;
  min-width: 0;
  padding-inline: 4px;
}

.directory-section-label {
  padding: 4px 8px 2px;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.3;
}

.directory-private-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.directory-private-entry {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding-inline: 4px 0;
  border-radius: 3px;
}

.directory-private-entry--archived > .directory-private-face,
.directory-private-entry--archived > .directory-private-button {
  opacity: 0.65;
}

.directory-group-archive {
  flex: 0 0 auto;
  margin-inline-end: 4px;
}

.directory-hide-error {
  padding-inline: 12px;
  font-size: 12px;
}

.directory-private-face {
  flex: 0 0 auto;
  margin-inline-start: 4px;
}

.directory-private-button {
  width: 100%;
  min-width: 0;
}

.directory-private-entry .directory-private-button {
  flex: 1 1 auto;
}

.directory-private-row,
.directory-room-row {
  width: 100%;
  min-width: 0;
}

.directory-row-actions {
  flex: 0 0 auto;
}

.directory-drag-handle {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 16px;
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

.directory-label--project {
  font-weight: 650;
  letter-spacing: -0.02em;
}

.directory-label--workspace {
  font-weight: 500;
}

.directory-label--unread {
  font-weight: 600;
}

.directory-room-main {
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

@media (max-width: 1023px) {
  .directory-tree {
    padding-inline: 6px;
  }

  .directory-branch--workspaces {
    padding-left: 8px;
  }

  .directory-branch--rooms {
    padding-left: 10px;
  }
}
</style>
