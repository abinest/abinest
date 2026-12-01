import { computed, type ComputedRef } from "vue";

import { usePublicSettings } from "@/composables/usePublicSettings";
import { useAuthStore } from "@/stores/auth.store";

export function useCanCreateProjects(): ComputedRef<boolean> {
  const auth = useAuthStore();
  const { access } = usePublicSettings();
  return computed(() => access.value.projectCreation === "everyone" || auth.user?.role === "ADMIN");
}
