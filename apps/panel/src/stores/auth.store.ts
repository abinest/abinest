import {
  type AuthSession,
  type LoginInput,
  type PublicUser,
  type RegisterInput,
} from "@app/contracts";
import { defineStore } from "pinia";
import { computed, ref } from "vue";

import { authApi } from "@/api/auth.api";

const LEGACY_ACCESS_TOKEN_KEY = "abitrack.accessToken";
const LEGACY_REFRESH_TOKEN_KEY = "abitrack.refreshToken";

/** Client-side auth session: public user only (credentials are HttpOnly cookies). */
export const useAuthStore = defineStore("auth", () => {
  const user = ref<PublicUser | null>(null);
  const sessionReady = ref(false);

  const isAuthenticated = computed(() => user.value != null);

  function purgeLegacyTokenStorage(): void {
    localStorage.removeItem(LEGACY_ACCESS_TOKEN_KEY);
    localStorage.removeItem(LEGACY_REFRESH_TOKEN_KEY);
  }

  function setSession(session: AuthSession): void {
    user.value = session.user;
  }

  function clearSession(): void {
    user.value = null;
  }

  function setUser(next: PublicUser): void {
    user.value = next;
  }

  async function ensureCsrf(): Promise<void> {
    await authApi.ensureCsrf();
  }

  /** Boot: CSRF cookie, then /auth/me. 401 → signed out (no refresh). */
  async function hydrateSession(): Promise<void> {
    purgeLegacyTokenStorage();
    try {
      await ensureCsrf();
      user.value = await authApi.me();
    } catch {
      clearSession();
    } finally {
      sessionReady.value = true;
    }
  }

  async function login(input: LoginInput): Promise<void> {
    await ensureCsrf();
    setSession(await authApi.login(input));
  }

  async function register(input: RegisterInput): Promise<void> {
    await ensureCsrf();
    setSession(await authApi.register(input));
  }

  async function logout(): Promise<void> {
    await authApi.logout().catch(() => undefined);
    clearSession();
  }

  async function fetchMe(): Promise<PublicUser> {
    const me = await authApi.me();
    user.value = me;
    return me;
  }

  return {
    user,
    sessionReady,
    isAuthenticated,
    setSession,
    setUser,
    clearSession,
    ensureCsrf,
    hydrateSession,
    login,
    register,
    logout,
    fetchMe,
  };
});
