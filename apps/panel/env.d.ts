/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Dev fallback when `window.__ENV__` is unset (see `public/env.js`). */
  readonly VITE_API_BASE_URL?: string;
  /** Optional Socket.IO origin; defaults to the page origin when unset. */
  readonly VITE_WS_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** Public runtime config injected by `/env.js` (Docker entrypoint / local defaults). */
interface RuntimeWindowEnv {
  API_BASE_URL?: string;
  WS_BASE_URL?: string;
  APP_ENV?: "development" | "staging" | "production";
}

interface Window {
  __ENV__?: RuntimeWindowEnv;
}

declare module "*.vue" {
  import type { DefineComponent } from "vue";

  const component: DefineComponent<Record<string, never>, Record<string, never>, unknown>;
  export default component;
}

/** Shared runtime handed to panel plugin entries; set by the plugin loader before any entry is imported. */
interface AbinestHostGlobals {
  vue: object;
  naiveUi: object;
  versions: { vue: string; naiveUi: string };
}

interface Window {
  __ABINEST__?: AbinestHostGlobals;
}
