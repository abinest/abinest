import { computed, type ComputedRef, useId } from "vue";

import { participantLabel } from "@/composables/useCallLabel";
import { useCallStore } from "@/stores/call.store";

export function useCallShareMarks(): {
  peerSharer: ComputedRef<string | null>;
  peerSharingId: string;
  ownSharingId: string;
  describedBy: ComputedRef<string | undefined>;
} {
  const calls = useCallStore();
  const peerSharingId = useId();
  const ownSharingId = useId();
  const peerSharer = computed(() => {
    const call = calls.current;
    const screen = calls.remoteScreen;
    return call && screen ? participantLabel(call, screen.userId) : null;
  });
  // The control around the identity names itself, which hides the marks unless it points at them.
  const describedBy = computed(() => {
    const ids = [calls.sharing && ownSharingId, peerSharer.value !== null && peerSharingId];
    return ids.filter(Boolean).join(" ") || undefined;
  });
  return { peerSharer, peerSharingId, ownSharingId, describedBy };
}
