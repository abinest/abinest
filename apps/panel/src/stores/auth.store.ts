import {
  type AuthSession,
  type LoginInput,
  type PublicUser,
  type RegisterInput,
} from "@app/contracts";
import { defineStore } from "pinia";
import { computed, ref } from "vue";

import { authApi } from "@/api/auth.api";

const ACCESS_TOKEN_KEY = "abitrack.accessToken";
const REFRESH_TOKEN_KEY = "abitrack.refreshToken";

/** Client-side auth session (tokens + current user). */
export const useAuthStore = defineStore("auth", () => {
  const accessToken = ref<string | null>(localStorage.getItem(ACCESS_TOKEN_KEY));
  const refreshToken = ref<string | null>(localStorage.getItem(REFRESH_TOKEN_KEY));
  const user = ref<PublicUser | null>(null);

  const isAuthenticated = computed(() => Boolean(accessToken.value));

  function persistTokens(access: string | null, refresh: string | null): void {
    accessToken.value = access;
    refreshToken.value = refresh;

    if (access) {
      localStorage.setItem(ACCESS_TOKEN_KEY, access);
    } else {
      localStorage.removeItem(ACCESS_TOKEN_KEY);
    }

    if (refresh) {
      localStorage.setItem(REFRESH_TOKEN_KEY, refresh);
    } else {
      localStorage.removeItem(REFRESH_TOKEN_KEY);
    }
  }

  function setSession(session: AuthSession): void {
    persistTokens(session.accessToken, session.refreshToken);
    user.value = session.user;
  }

  function clearSession(): void {
    persistTokens(null, null);
    user.value = null;
  }

  async function login(input: LoginInput): Promise<void> {
    setSession(await authApi.login(input));
  }

  async function register(input: RegisterInput): Promise<void> {
    setSession(await authApi.register(input));
  }

  async function logout(): Promise<void> {
    const token = refreshToken.value;
    if (token) {
      // Best-effort server-side revocation; local session is already cleared.
      await authApi.logout(token).catch(() => undefined);
    }
    clearSession();
  }

  async function fetchMe(): Promise<PublicUser> {
    const me = await authApi.me();
    user.value = me;
    return me;
  }

  /** Rotates the token pair. Returns the new access token, or null on failure. */
  async function refreshSession(): Promise<string | null> {
    if (!refreshToken.value) {
      return null;
    }

    try {
      const tokens = await authApi.refresh(refreshToken.value);
      persistTokens(tokens.accessToken, tokens.refreshToken);
      return tokens.accessToken;
    } catch {
      clearSession();
      return null;
    }
  }

  return {
    accessToken,
    refreshToken,
    user,
    isAuthenticated,
    setSession,
    clearSession,
    login,
    register,
    logout,
    fetchMe,
    refreshSession,
  };
});
