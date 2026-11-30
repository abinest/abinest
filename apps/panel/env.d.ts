/// <reference types="vite/client" />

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
