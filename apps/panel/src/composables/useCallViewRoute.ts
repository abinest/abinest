import { computed, type ComputedRef } from "vue";
import { useRoute } from "vue-router";

export function useCallViewRoute(): { shownCallId: ComputedRef<string | null> } {
  const route = useRoute();
  const shownCallId = computed(() => (route.name === "call" ? String(route.params.callId) : null));
  return { shownCallId };
}
