import {
  type AuthSession,
  type LoginInput,
  type PublicUser,
  type RegisterInput,
} from "@abinest/contracts";
import { defineStore } from "pinia";
import { computed, ref } from "vue";

import { authApi } from "@/api/auth.api";

/** Client-side auth session: public user only (credentials are HttpOnly cookies). */
export const useAuthStore = defineStore("auth", () => {
  const user = ref<PublicUser | null>(null);
  const sessionReady = ref(false);

  const isAuthenticated = computed(() => user.value != null);

  // The API can report an expired password before the cached date says so (a shortened limit).
  const expiredByApi = ref(false);
  const passwordExpired = computed(() => {
    const expiresAt = user.value?.passwordExpiresAt;
    return expiredByApi.value || (expiresAt != null && new Date(expiresAt).getTime() <= Date.now());
  });

  // Same as above: turning verification on mid-session shows up as an API error first.
  const pendingByApi = ref(false);
  const emailVerificationPending = computed(
    () => pendingByApi.value || user.value?.emailVerificationPending === true,
  );

  // Registration already emailed a code, so the verification screen must not ask for a second one.
  const codeSentOnRegistration = ref(false);

  function setSession(session: AuthSession): void {
    user.value = session.user;
    expiredByApi.value = false;
    pendingByApi.value = false;
  }

  function clearSession(): void {
    user.value = null;
    expiredByApi.value = false;
    pendingByApi.value = false;
    codeSentOnRegistration.value = false;
  }

  function setUser(next: PublicUser): void {
    user.value = next;
    expiredByApi.value = false;
    pendingByApi.value = false;
  }

  function markPasswordExpired(): void {
    expiredByApi.value = true;
  }

  function markEmailVerificationPending(): void {
    pendingByApi.value = true;
  }

  /** Reads and clears the registration flag, so only the first screen skips the request. */
  function takeCodeSentOnRegistration(): boolean {
    const sent = codeSentOnRegistration.value;
    codeSentOnRegistration.value = false;
    return sent;
  }

  async function ensureCsrf(): Promise<void> {
    await authApi.ensureCsrf();
  }

  /** Boot: CSRF cookie, then /auth/me. 401 → signed out (no refresh). */
  async function hydrateSession(): Promise<void> {
    try {
      await ensureCsrf();
      setUser(await authApi.me());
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
    const session = await authApi.register(input);
    setSession(session);
    codeSentOnRegistration.value = session.user.emailVerificationPending === true;
  }

  async function logout(): Promise<void> {
    await authApi.logout().catch(() => undefined);
    clearSession();
  }

  async function fetchMe(): Promise<PublicUser> {
    const me = await authApi.me();
    setUser(me);
    return me;
  }

  return {
    user,
    sessionReady,
    isAuthenticated,
    passwordExpired,
    markPasswordExpired,
    emailVerificationPending,
    markEmailVerificationPending,
    takeCodeSentOnRegistration,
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
