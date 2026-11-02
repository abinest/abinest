import { ref } from "vue";

const navError = ref<string | null>(null);

/** Carries a failed notification mark onto the permalink destination. */
export function useNotificationNavError() {
  return { navError };
}
