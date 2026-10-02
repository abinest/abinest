import axios, { type InternalAxiosRequestConfig } from "axios";

import { runtimeEnv } from "@/config/runtime-env";
import { useAuthStore } from "@/stores/auth.store";

/** Base URL including the API prefix + version (from runtime `/env.js`). */
export const API_BASE_URL = runtimeEnv.API_BASE_URL;

type RetriableConfig = InternalAxiosRequestConfig & { _retry?: boolean };

/** Shared, authenticated axios instance. Feature clients build on top of this. */
export const http = axios.create({ baseURL: API_BASE_URL });

http.interceptors.request.use((config) => {
  const auth = useAuthStore();
  if (auth.accessToken) {
    config.headers.Authorization = `Bearer ${auth.accessToken}`;
  }
  return config;
});

// Single-flight refresh: concurrent 401s share one refresh round-trip.
let refreshInFlight: Promise<string | null> | null = null;

http.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!axios.isAxiosError(error) || !error.response) {
      return Promise.reject(error instanceof Error ? error : new Error("Request failed"));
    }

    const auth = useAuthStore();
    const original = error.config as RetriableConfig | undefined;
    const canRetry =
      error.response.status === 401 && original && !original._retry && Boolean(auth.refreshToken);

    if (!canRetry) {
      return Promise.reject(error);
    }

    // Narrowed by `canRetry` (requires a defined `original` config).
    original._retry = true;
    refreshInFlight ??= auth.refreshSession();
    const newAccessToken = await refreshInFlight.finally(() => {
      refreshInFlight = null;
    });

    if (!newAccessToken) {
      auth.clearSession();
      return Promise.reject(error);
    }

    original.headers.Authorization = `Bearer ${newAccessToken}`;
    return http(original);
  },
);
