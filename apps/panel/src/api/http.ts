import axios from "axios";

import { useAuthStore } from "@/stores/auth.store";

export const API_BASE_URL = "/api/v1";

const CSRF_COOKIE = "csrf";
const CSRF_HEADER = "X-CSRF-Token";

function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") {
    return undefined;
  }
  const prefix = `${name}=`;
  for (const part of document.cookie.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return undefined;
}

function isPasswordExpiredBody(body: unknown): boolean {
  return (
    typeof body === "object" &&
    body !== null &&
    "code" in body &&
    body.code === "AUTH_PASSWORD_EXPIRED"
  );
}

/** Shared axios instance: cookies + CSRF header, never Authorization. */
export const http = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

http.interceptors.request.use((config) => {
  const method = (config.method ?? "get").toUpperCase();
  if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    const csrf = readCookie(CSRF_COOKIE);
    if (csrf) {
      config.headers.set(CSRF_HEADER, csrf);
    }
  }
  return config;
});

http.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!axios.isAxiosError(error) || !error.response) {
      return Promise.reject(error instanceof Error ? error : new Error("Request failed"));
    }

    if (error.response.status === 401) {
      const auth = useAuthStore();
      auth.clearSession();
    }

    if (error.response.status === 403 && isPasswordExpiredBody(error.response.data)) {
      useAuthStore().markPasswordExpired();
    }

    return Promise.reject(error);
  },
);
