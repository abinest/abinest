import { type CallParticipant, type CallView } from "@abinest/contracts";
import { useI18n } from "vue-i18n";

import { useDirectoryQuery } from "@/composables/useDirectoryQuery";
import { personLabel } from "@/lib/person-label";
import { useCallStore } from "@/stores/call.store";

export function participantLabel(call: CallView, userId: string): string {
  const person = call.participants.find((item) => item.user.id === userId)?.user;
  return person ? personLabel(person) : "";
}

export function useCallLabel(): {
  callPeer: (call: CallView) => CallParticipant["user"] | undefined;
  /** Null only for a private call whose other account is gone. */
  callLabel: (call: CallView) => string | null;
} {
  const { t } = useI18n();
  const calls = useCallStore();
  // The directory holds the group's name as this user sees it, derived names included.
  const directory = useDirectoryQuery();

  function callPeer(call: CallView): CallParticipant["user"] | undefined {
    return call.roomKind === "PRIVATE" ? calls.otherParticipantOf(call)?.user : undefined;
  }

  function callLabel(call: CallView): string | null {
    if (call.roomKind === "GROUP") {
      const room = directory.data.value?.directRooms.find((item) => item.id === call.roomId);
      return room?.kind === "GROUP" ? room.name : t("calls.group");
    }
    const peer = callPeer(call);
    return peer ? personLabel(peer) : null;
  }

  return { callPeer, callLabel };
}
