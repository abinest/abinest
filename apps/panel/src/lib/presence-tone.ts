import { type DisplayedPresence, type UserAvailability } from "@abinest/contracts";

/** Visual tone for presence dots and labels (matches product color rules). */
export type PresenceTone = "available" | "away" | "busy" | "offline";

export function presenceTone(status: DisplayedPresence | UserAvailability): PresenceTone {
  switch (status) {
    case "AVAILABLE":
      return "available";
    case "AWAY":
      return "away";
    case "BUSY":
    case "DO_NOT_DISTURB":
      return "busy";
    case "OFFLINE":
    case "INVISIBLE":
      return "offline";
  }
}
