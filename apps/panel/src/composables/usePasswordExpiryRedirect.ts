import { watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useAuthStore } from "@/stores/auth.store";

/** Sends a signed-in user to the forced change screen the moment the API reports an expired password. */
export function usePasswordExpiryRedirect(): void {
  const auth = useAuthStore();
  const route = useRoute();
  const router = useRouter();

  watch(
    () => auth.isAuthenticated && auth.passwordExpired,
    (expired) => {
      if (expired && route.name !== "password-expired") {
        void router.replace({ name: "password-expired", query: { redirect: route.fullPath } });
      }
    },
  );
}
