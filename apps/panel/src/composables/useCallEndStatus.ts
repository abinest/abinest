import { type CallView } from "@abinest/contracts";
import { useI18n } from "vue-i18n";

import { personLabel } from "@/lib/person-label";
import { useCallStore } from "@/stores/call.store";

export function useCallEndStatus(): { endStatus: (call: CallView) => string } {
  const { t } = useI18n();
  const calls = useCallStore();

  // Nobody in particular answered or declined a group call, and only its caller was waiting.
  function groupEndStatus(call: CallView): string {
    if (calls.participationOf(call)?.user.id === call.callerId) {
      if (call.outcome === "DECLINED") {
        return t("calls.everyoneDeclined");
      }
      if (call.outcome === "MISSED") {
        return t("calls.nobodyAnswered");
      }
    }
    return t("calls.ended");
  }

  function endStatus(call: CallView): string {
    if (call.roomKind === "GROUP") {
      return groupEndStatus(call);
    }
    const peer = calls.otherParticipantOf(call)?.user;
    if (peer && call.callerId !== peer.id) {
      const name = personLabel(peer);
      if (call.outcome === "DECLINED") {
        return t("calls.declinedBy", { name });
      }
      if (call.outcome === "MISSED") {
        return t("calls.noAnswer", { name });
      }
    }
    return t("calls.ended");
  }

  return { endStatus };
}
