import { useNow } from "@vueuse/core";
import { type ComputedRef, computed } from "vue";

import { formatCallDuration } from "@/lib/call-duration";
import { useCallStore } from "@/stores/call.store";

export function useCallElapsed(): { elapsed: ComputedRef<string | null> } {
  const calls = useCallStore();
  const now = useNow({ interval: 1_000 });
  const elapsed = computed(() => {
    const answeredAt = calls.current?.answeredAt;
    return answeredAt ? formatCallDuration(now.value.getTime() - Date.parse(answeredAt)) : null;
  });
  return { elapsed };
}
