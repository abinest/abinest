import { type CallView } from "@abinest/contracts";
import { useI18n } from "vue-i18n";

import { personLabel } from "@/lib/person-label";
import { useCallStore } from "@/stores/call.store";

export function useCallEndStatus(): { endStatus: (call: CallView) => string } {
  const { t } = useI18n();
  const calls = useCallStore();

  function endStatus(call: CallView): string {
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
