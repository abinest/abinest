<script setup lang="ts">
import { type Room } from "@abinest/contracts";
import { LogOutIcon, UserMinusIcon } from "@lucide/vue";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import {
  NButton,
  NDrawer,
  NDrawerContent,
  NEmpty,
  NFlex,
  NIcon,
  NPopconfirm,
  NText,
  useMessage,
} from "naive-ui";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import { queryKeys } from "@/api/query-keys";
import { roomsApi } from "@/api/rooms.api";
import PersonHotspot from "@/components/person/PersonHotspot.vue";
import PresenceIndicator from "@/components/presence/PresenceIndicator.vue";
import PresenceStatusCaption from "@/components/presence/PresenceStatusCaption.vue";
import GroupAddPeople from "@/components/rooms/GroupAddPeople.vue";
import GroupNameForm from "@/components/rooms/GroupNameForm.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useAuthStore } from "@/stores/auth.store";

const props = defineProps<{
  room: Room;
}>();

const open = defineModel<boolean>("show", { required: true });

const { t } = useI18n();
const router = useRouter();
const message = useMessage();
const queryClient = useQueryClient();
const auth = useAuthStore();
const { messageFor } = useErrorMessage();

const isGroup = computed(() => props.room.kind === "GROUP");
const writeError = ref<string | null>(null);

watch([() => props.room.id, open], () => {
  writeError.value = null;
});

const people = computed(() =>
  props.room.participants.map((participant) => {
    const name = participant.name?.trim() ?? "";
    return {
      id: participant.userId,
      email: participant.email,
      name: participant.name,
      avatarUpdatedAt: participant.avatarUpdatedAt,
      label: name.length > 0 ? name : participant.email,
      detail: name.length > 0 ? participant.email : null,
      self: participant.userId === auth.user?.id,
    };
  }),
);

const memberCountLabel = computed(() => t("rooms.memberCount", { count: people.value.length }));

const leaveConfirm = computed(() =>
  people.value.length === 1 ? t("rooms.leaveGroupLastConfirm") : t("rooms.leaveGroupConfirm"),
);

const remove = useMutation({
  mutationFn: (input: { roomId: string; userId: string; leaving: boolean }) =>
    roomsApi.removeParticipant(input.roomId, input.userId),
  onSuccess: async (_result, input) => {
    writeError.value = null;
    if (input.leaving) {
      open.value = false;
      message.success(t("rooms.leftGroup"));
      await router.replace({ name: "dashboard" });
      // Only after leaving the route, so the departed room is not refetched while on screen.
      queryClient.removeQueries({ queryKey: queryKeys.rooms.detail(input.roomId) });
    } else {
      message.success(t("rooms.participantRemoved"));
      await queryClient.invalidateQueries({
        queryKey: queryKeys.rooms.detail(input.roomId),
        exact: true,
      });
    }
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
  },
  onError: (error: unknown) => {
    writeError.value = messageFor(error);
  },
});

function isRemoving(userId: string): boolean {
  return remove.isPending.value && remove.variables.value?.userId === userId;
}

function confirmRemove(userId: string, leaving: boolean): boolean {
  if (!remove.isPending.value) {
    writeError.value = null;
    remove.mutate({ roomId: props.room.id, userId, leaving });
  }
  return true;
}
</script>

<template>
  <NDrawer v-model:show="open" placement="right" width="min(100vw, 360px)">
    <NDrawerContent closable>
      <template #header>
        <div class="room-roster-heading">
          <span class="room-roster-title">{{ t("rooms.rosterTitle") }}</span>
          <NText class="room-roster-count" depth="3">{{ memberCountLabel }}</NText>
        </div>
      </template>
      <NFlex v-if="isGroup" vertical :size="12" class="room-roster-manage">
        <GroupNameForm :room="room" />
        <GroupAddPeople :room="room" />
        <NText v-if="writeError" type="error">{{ writeError }}</NText>
      </NFlex>
      <NEmpty
        v-if="people.length === 0"
        class="room-roster-empty"
        size="small"
        :description="t('rooms.rosterEmpty')"
      />
      <ul v-else class="room-roster-list">
        <li v-for="person in people" :key="person.id" class="room-roster-row">
          <PersonHotspot
            :person="{
              id: person.id,
              email: person.email,
              name: person.name,
              avatarUpdatedAt: person.avatarUpdatedAt,
            }"
          >
            <PresenceIndicator :user-id="person.id">
              <PersonAvatar :person="person" :size="32" />
            </PresenceIndicator>
          </PersonHotspot>
          <div class="room-roster-copy">
            <div class="room-roster-name-line">
              <PersonHotspot
                :person="{
                  id: person.id,
                  email: person.email,
                  name: person.name,
                  avatarUpdatedAt: person.avatarUpdatedAt,
                }"
              >
                <NText class="room-roster-label">{{ person.label }}</NText>
              </PersonHotspot>
            </div>
            <NText v-if="person.detail" class="room-roster-detail" depth="3">
              {{ person.detail }}
            </NText>
            <PresenceStatusCaption :user-id="person.id" />
          </div>
          <NPopconfirm
            v-if="isGroup"
            :positive-text="person.self ? t('rooms.leaveGroup') : t('projects.removeMember')"
            :negative-text="t('common.cancel')"
            :on-positive-click="() => confirmRemove(person.id, person.self)"
          >
            <template #trigger>
              <NButton
                quaternary
                circle
                size="small"
                :class="person.self ? 'room-roster-leave' : 'room-roster-remove'"
                :title="
                  person.self
                    ? t('rooms.leaveGroup')
                    : t('rooms.removeParticipant', { name: person.label })
                "
                :aria-label="
                  person.self
                    ? t('rooms.leaveGroup')
                    : t('rooms.removeParticipant', { name: person.label })
                "
                :loading="isRemoving(person.id)"
                :disabled="remove.isPending.value"
              >
                <template #icon>
                  <NIcon :size="16" :component="person.self ? LogOutIcon : UserMinusIcon" />
                </template>
              </NButton>
            </template>
            <span class="room-roster-confirm">
              {{
                person.self
                  ? leaveConfirm
                  : t("rooms.removeParticipantConfirm", { name: person.label })
              }}
            </span>
          </NPopconfirm>
        </li>
      </ul>
    </NDrawerContent>
  </NDrawer>
</template>

<style scoped>
.room-roster-heading {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.room-roster-title {
  font-size: 16px;
  font-weight: 500;
  line-height: 1.25;
}

.room-roster-count {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  line-height: 1.3;
}

.room-roster-manage {
  margin-bottom: 16px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--n-border-color);
}

.room-roster-confirm {
  display: block;
  max-width: 16rem;
  line-height: 1.45;
}

.room-roster-empty {
  padding-block: 24px;
}

.room-roster-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.room-roster-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
  padding: 8px 4px;
  border-radius: 3px;
}

.room-roster-copy {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  padding-top: 1px;
}

.room-roster-name-line {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.room-roster-label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.room-roster-detail {
  overflow: hidden;
  font-size: 12px;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
