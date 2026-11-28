import { type UserAvailability } from "@abinest/contracts";
import { useI18n } from "vue-i18n";

export function useAvailabilityLabel(): (value: UserAvailability) => string {
  const { t } = useI18n();
  return (value) => {
    switch (value) {
      case "AVAILABLE":
        return t("presence.available");
      case "AWAY":
        return t("presence.away");
      case "BUSY":
        return t("presence.busy");
      case "DO_NOT_DISTURB":
        return t("presence.doNotDisturb");
      case "INVISIBLE":
        return t("presence.appearOffline");
    }
  };
}
