import { type Room } from "@abinest/contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { useMessage } from "naive-ui";
import {
  computed,
  toValue,
  type MaybeRefOrGetter,
} from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import { queryKeys } from "@/api/query-keys";
import { roomsApi } from "@/api/rooms.api";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useAuthStore } from "@/stores/auth.store";
import { type PersonIdentity } from "@/stores/person-profile.store";

export function usePersonChatAction(
  person: MaybeRefOrGetter<PersonIdentity | null | undefined>,
) {
  const { t } = useI18n();
  const route = useRoute();
  const router = useRouter();
  const queryClient = useQueryClient();
  const message = useMessage();
  const { messageFor } = useErrorMessage();
  const auth = useAuthStore();

  const resolved = computed(() => toValue(person) ?? null);

  const isSelf = computed(
    () => resolved.value != null && auth.user?.id === resolved.value.id,
  );

  const currentPrivatePeerId = computed(() => {
    const roomId = route.params.roomId;
    if (typeof roomId !== "string" || roomId.length === 0) {
      return null;
    }
    const room = queryClient.getQueryData<Room>(queryKeys.rooms.detail(roomId));
    if (!room || room.kind !== "PRIVATE" || !room.otherUser) {
      return null;
    }
    return room.otherUser.id;
  });

  const showMessage = computed(
    () =>
      resolved.value != null &&
      !isSelf.value &&
      resolved.value.id !== currentPrivatePeerId.value,
  );

  const showEditProfile = computed(() => isSelf.value);

  const showActions = computed(
    () => showMessage.value || showEditProfile.value,
  );

  const openPrivate = useMutation({
    mutationFn: (userId: string) => roomsApi.openPrivate(userId),
    onSuccess: async (room) => {
      message.success(t("person.messageOpened"));
      await router.push({ name: "rooms", params: { roomId: room.id } });
    },
  });

  async function messagePerson(): Promise<string | null> {
    const target = resolved.value;
    if (!target || !showMessage.value) {
      return null;
    }
    try {
      await openPrivate.mutateAsync(target.id);
      return null;
    } catch (error: unknown) {
      return messageFor(error);
    }
  }

  async function editProfile(): Promise<void> {
    await router.push({ name: "profile" });
  }

  return {
    isSelf,
    showMessage,
    showEditProfile,
    showActions,
    isPending: computed(() => openPrivate.isPending.value),
    messagePerson,
    editProfile,
  };
}
