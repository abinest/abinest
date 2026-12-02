import { watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useAuthStore } from "@/stores/auth.store";

/** Sends a signed-in user to the verification screen the moment the API reports a pending email. */
export function useEmailVerificationRedirect(): void {
  const auth = useAuthStore();
  const route = useRoute();
  const router = useRouter();

  watch(
    () => auth.isAuthenticated && auth.emailVerificationPending,
    (pending) => {
      if (pending && route.name !== "verify-email") {
        void router.replace({ name: "verify-email", query: { redirect: route.fullPath } });
      }
    },
  );
}
