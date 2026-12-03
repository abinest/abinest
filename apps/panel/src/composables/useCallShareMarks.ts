import { computed, type ComputedRef, useId } from "vue";

import { useCallStore } from "@/stores/call.store";

export function useCallShareMarks(): {
  peerSharing: ComputedRef<boolean>;
  peerSharingId: string;
  ownSharingId: string;
  describedBy: ComputedRef<string | undefined>;
} {
  const calls = useCallStore();
  const peerSharingId = useId();
  const ownSharingId = useId();
  const peerSharing = computed(() => calls.remoteScreen !== null);
  // The control around the identity names itself, which hides the marks unless it points at them.
  const describedBy = computed(() => {
    const ids = [calls.sharing && ownSharingId, peerSharing.value && peerSharingId];
    return ids.filter(Boolean).join(" ") || undefined;
  });
  return { peerSharing, peerSharingId, ownSharingId, describedBy };
}
